// Clerk → Firebase 이전 1단계: 기존 가입자의 '인증된 이메일 → Clerk userId'를 Redis에 저장한다.
// 새 계정이 같은 이메일(인증됨)로 처음 로그인하면 api/sync.ts가 이걸 보고 예전 진도를 붙여 준다.
// 사용: node scripts/migrate_clerk_export.mjs <env 파일>   (CLERK_SECRET_KEY, KV_REST_API_URL/TOKEN 필요)
import { readFileSync } from 'node:fs'
import { Redis } from '@upstash/redis'

const env = Object.fromEntries(
  readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }),
)
const redis = new Redis({ url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN })

const users = []
for (let offset = 0; ; offset += 100) {
  const r = await fetch(`https://api.clerk.com/v1/users?limit=100&offset=${offset}`, { headers: { authorization: `Bearer ${env.CLERK_SECRET_KEY}` } })
  const page = await r.json()
  users.push(...page)
  if (page.length < 100) break
}

let mapped = 0, withProgress = 0, skipped = 0
for (const u of users) {
  const emails = u.email_addresses.filter((e) => e.verification?.status === 'verified').map((e) => e.email_address.toLowerCase())
  if (!emails.length) { skipped++; continue }
  if (await redis.exists(`voca:user:${u.id}`)) withProgress++
  for (const e of emails) { await redis.set(`voca:migrate:${e}`, u.id); mapped++ }
}
console.log({ users: users.length, mapped, withProgress, skipped })
