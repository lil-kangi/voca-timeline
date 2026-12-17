import { createRemoteJWKSet, jwtVerify } from 'jose'
import { Redis } from '@upstash/redis'

// 로그인한 계정별 진도(JSON) 저장/불러오기
// 저장 형태: voca:user:fb:<Firebase uid> → { updatedAt, state }
// Clerk에서 옮겨 온 사용자: voca:migrate:<이메일> → 예전 Clerk userId (voca:user:<Clerk userId>에 예전 진도)

declare const process: { env: Record<string, string | undefined> }

const MAX_BYTES = 2_000_000

type Saved = { updatedAt: number; state: unknown }

let redis: Redis | undefined
function db() {
  redis ??= new Redis({
    url: (process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL)!,
    token: (process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN)!,
  })
  return redis
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

// Firebase 로그인 토큰 검증 (구글 공개 키로 서명 확인, 서비스 계정 키 필요 없음)
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? process.env.VITE_FIREBASE_PROJECT_ID
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))

type Who = { key: string; email?: string; verified: boolean }

/** Authorization: Bearer <Firebase ID 토큰> → 저장 키 (실패하면 null) */
async function userOf(req: Request): Promise<Who | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token || !PROJECT_ID) return null
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${PROJECT_ID}`, audience: PROJECT_ID })
    if (typeof payload.sub !== 'string' || !payload.sub) return null
    return {
      key: `voca:user:fb:${payload.sub}`,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined,
      verified: payload.email_verified === true,
    }
  } catch {
    return null
  }
}

/** 학습량(본 Day 수 + 복습 카드 수) */
const amount = (s: Saved | null) => {
  const st = (s?.state ?? {}) as { days?: object; cards?: object }
  return Object.keys(st.days ?? {}).length + Object.keys(st.cards ?? {}).length
}

/**
 * 예전(Clerk) 계정 진도가 있으면 새 계정으로 옮긴다. 인증된 이메일일 때만, 한 번만.
 * 새 계정 진도보다 학습량이 많으면 예전 진도를 '지금' 시각으로 올려서, 기기에 남은 새 진도에 덮이지 않게 한다.
 */
async function migrate(who: Who) {
  if (!who.email || !who.verified) return
  const mkey = `voca:migrate:${who.email}`
  const oldId = await db().get<string>(mkey)
  if (!oldId) return
  const old = await db().get<Saved>(`voca:user:${oldId}`)
  if (old) {
    const cur = await db().get<Saved>(who.key)
    if (!cur || amount(old) > amount(cur)) await db().set(who.key, { updatedAt: Math.max(Date.now(), (cur?.updatedAt ?? 0) + 1), state: old.state } satisfies Saved)
  }
  await db().del(mkey)
}

export async function GET(req: Request) {
  const who = await userOf(req)
  if (!who) return json({ error: 'unauthorized' }, 401)
  await migrate(who)
  const saved = await db().get<Saved>(who.key)
  if (!saved) return json({ error: 'not found' }, 404)
  return json(saved)
}

export async function PUT(req: Request) {
  const who = await userOf(req)
  if (!who) return json({ error: 'unauthorized' }, 401)
  // 예전 계정 진도 이전은 불러올 때(GET)만 확인한다. 앱은 항상 먼저 불러온 뒤에 저장하므로 저장 때마다 물을 필요가 없다.
  const text = await req.text()
  if (text.length > MAX_BYTES) return json({ error: 'too large' }, 413)
  let body: { updatedAt?: number; state?: { v?: number }; allowShrink?: boolean }
  try {
    body = JSON.parse(text)
  } catch {
    return json({ error: 'bad json' }, 400)
  }
  const { updatedAt, state } = body
  if (typeof updatedAt !== 'number' || !state || state.v !== 1) return json({ error: 'bad request' }, 400)

  // 서버에 더 최근 기록이 있으면 덮어쓰지 않고 그걸 돌려준다
  const cur = await db().get<Saved>(who.key)
  if (cur && cur.updatedAt > updatedAt) return json(cur, 409)
  // 안전장치: 학습량(Day·카드)은 평소엔 줄지 않는다. 진도 초기화·가져오기로 일부러 줄이는 게 아니면 덮어쓰지 않고 서버 진도를 돌려준다.
  if (cur && !body.allowShrink && amount({ updatedAt, state }) < amount(cur)) return json(cur, 409)

  await db().set(who.key, { updatedAt, state } satisfies Saved)
  return json({ ok: true, updatedAt })
}
