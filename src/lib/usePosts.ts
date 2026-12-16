import { useEffect, useState } from 'react'
import { WORD, fallbackPost, loadPosts, postsCached, type Post } from './data'

/** 여러 Day의 트윗 문장을 불러와 id → Post 조회 함수를 돌려준다. */
export function usePosts(days: number[]) {
  const key = [...new Set(days)].sort((a, b) => a - b).join(',')
  const [, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    const ds = key ? key.split(',').map(Number) : []
    const run = () =>
      Promise.all(ds.map(loadPosts)).then(() => {
        if (!alive) return
        setTick((t) => t + 1)
        // 네트워크 실패로 못 불러온 Day가 있으면 3초 뒤 다시
        if (ds.some((d) => !postsCached(d))) setTimeout(() => alive && run(), 3000)
      })
    run()
    return () => {
      alive = false
    }
  }, [key])
  return (id: string): Post | undefined => {
    const w = WORD.get(id)
    if (!w) return undefined
    const m = postsCached(w.day)
    if (!m) return undefined
    return m[id] ?? fallbackPost(w)
  }
}
