import { del, list, put } from '@vercel/blob'
import { handleSchedule } from '@vercel/schedules'
import { Redis } from '@upstash/redis'

// 하루 한 번(vercel.json schedules 'progress-backup') 모든 사용자 진도를 비공개 Blob에 파일 하나로 백업한다.
// - 대상: voca:user:* (진도만. 이메일이 든 voca:migrate:* 는 넣지 않는다)
// - 파일: backups/progress-YYYY-MM-DD.json (같은 날 다시 돌면 덮어씀), 14일 지난 파일은 지운다
// - 복구: scripts/restore_backup.mjs
// 공개 주소가 없는 함수라(schedule 트리거 전용) Vercel 스케줄러만 부를 수 있다.

declare const process: { env: Record<string, string | undefined> }

const KEEP_DAYS = 14

export const POST = handleSchedule(async (meta) => {
  const redis = new Redis({
    url: (process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL)!,
    token: (process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN)!,
  })

  const keys: string[] = []
  let cursor = '0'
  do {
    const [next, batch] = await redis.scan(cursor, { match: 'voca:user:*', count: 1000 })
    cursor = String(next)
    keys.push(...batch)
  } while (cursor !== '0')

  const users: Record<string, unknown> = {}
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100)
    const values = await redis.mget<unknown[]>(...chunk)
    chunk.forEach((k, j) => (users[k] = values[j]))
  }

  const day = meta.scheduledAt.toISOString().slice(0, 10)
  const body = JSON.stringify({ at: new Date().toISOString(), count: keys.length, users })
  await put(`backups/progress-${day}.json`, body, { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true })

  // 오래된 백업 지우기
  const cutoff = Date.now() - KEEP_DAYS * 86_400_000
  const { blobs } = await list({ prefix: 'backups/' })
  const old = blobs.filter((b) => new Date(b.uploadedAt).getTime() < cutoff).map((b) => b.url)
  if (old.length) await del(old)

  console.log(`backup ${day}: ${keys.length} users, ${(body.length / 1024).toFixed(0)} KB, removed ${old.length} old`)
})
