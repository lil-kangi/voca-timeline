// 진도 백업 복구. 백업 파일(backups/progress-YYYY-MM-DD.json)을 받아 Redis에 다시 넣는다.
// 1) 백업 받기:  vercel blob get backups/progress-2026-12-19.json --access private --rw-token <BLOB_READ_WRITE_TOKEN> -o b.json
//               (토큰은 .env.local, 또는 대시보드 Storage → voca-backup에서 내려받기)
// 2) 미리 보기:  node scripts/restore_backup.mjs <백업.json> <env 파일>                 ← 무엇이 바뀌는지만 보여 줌
// 3) 한 명 복구:  node scripts/restore_backup.mjs <백업.json> <env 파일> voca:user:fb:<uid> --apply
// 4) 전부 복구:  node scripts/restore_backup.mjs <백업.json> <env 파일> --all --apply   (주의: 그 이후 진도는 사라짐)
// env 파일: vercel env pull <파일> --environment=production  (KV_REST_API_URL/TOKEN 필요)
import { readFileSync } from 'node:fs'
import { Redis } from '@upstash/redis'

const [file, envFile, ...rest] = process.argv.slice(2)
if (!file || !envFile) {
  console.log('사용법은 파일 맨 위 주석 참고')
  process.exit(1)
}
const apply = rest.includes('--apply')
const all = rest.includes('--all')
const only = rest.filter((a) => !a.startsWith('--'))

const env = Object.fromEntries(readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
  .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const redis = new Redis({ url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN })
const backup = JSON.parse(readFileSync(file, 'utf8'))
const keys = all ? Object.keys(backup.users) : only
if (!keys.length) {
  console.log(`백업 ${backup.at}: ${backup.count}명. 복구할 키를 주거나 --all`)
  process.exit(0)
}
const amount = (s) => (s ? Object.keys(s.state?.days ?? {}).length + Object.keys(s.state?.cards ?? {}).length : 0)
for (const k of keys) {
  const saved = backup.users[k]
  if (!saved) { console.log('백업에 없음', k); continue }
  const cur = await redis.get(k)
  console.log(`${k}: 지금 학습량 ${amount(cur)} → 백업 ${amount(saved)}`)
  // 기기들이 복구본을 받아 가도록 저장 시각을 지금으로
  if (apply) await redis.set(k, { ...saved, updatedAt: Date.now() })
}
console.log(apply ? '복구했어요' : '미리 보기만 했어요 (--apply 를 붙이면 실제로 복구)')
