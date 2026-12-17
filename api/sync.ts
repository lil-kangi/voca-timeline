import { verifyToken } from '@clerk/backend'
import { Redis } from '@upstash/redis'

// 로그인한 계정별 진도(JSON) 저장/불러오기
// 저장 형태: voca:user:<Clerk userId> → { updatedAt, state }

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

/** Authorization: Bearer <Clerk 세션 토큰> → userId (실패하면 null) */
async function userOf(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  try {
    const payload = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY })
    return typeof payload.sub === 'string' ? payload.sub : null
  } catch {
    return null
  }
}

const key = (userId: string) => `voca:user:${userId}`

export async function GET(req: Request) {
  const userId = await userOf(req)
  if (!userId) return json({ error: 'unauthorized' }, 401)
  const saved = await db().get<Saved>(key(userId))
  if (!saved) return json({ error: 'not found' }, 404)
  return json(saved)
}

export async function PUT(req: Request) {
  const userId = await userOf(req)
  if (!userId) return json({ error: 'unauthorized' }, 401)
  const text = await req.text()
  if (text.length > MAX_BYTES) return json({ error: 'too large' }, 413)
  let body: { updatedAt?: number; state?: { v?: number } }
  try {
    body = JSON.parse(text)
  } catch {
    return json({ error: 'bad json' }, 400)
  }
  const { updatedAt, state } = body
  if (typeof updatedAt !== 'number' || !state || state.v !== 1) return json({ error: 'bad request' }, 400)

  // 서버에 더 최근 기록이 있으면 덮어쓰지 않고 그걸 돌려준다
  const cur = await db().get<Saved>(key(userId))
  if (cur && cur.updatedAt > updatedAt) return json(cur, 409)

  await db().set(key(userId), { updatedAt, state } satisfies Saved)
  return json({ ok: true, updatedAt })
}
