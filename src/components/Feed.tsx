import { loadDayAudio } from '../lib/tts'
import { useEffect, useRef } from 'react'
import { WORD, type Post } from '../lib/data'
import { Tweet } from './Tweet'

type Props = {
  ids: string[]
  getPost: (id: string) => Post | undefined
  hide: boolean
  liked: string[]
  marked: string[]
  onLike: (id: string) => void
  onMark: (id: string) => void
  rate: number
  /** 이어보기: 화면 맨 위에 있던 게시물 번호 */
  startAt?: number
  /** 스크롤할 때 화면 맨 위 게시물 번호 */
  onPosition?: (idx: number) => void
  /** 피드 끝에 거의 다 왔을 때 */
  onEnd?: () => void
  context?: (id: string) => string | undefined
}

const HEADER = 110 // 상단 헤더+탭 높이

export function Feed({ ids, getPost, hide, liked, marked, onLike, onMark, rate, startAt, onPosition, onEnd, context }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const restored = useRef(false)
  const ready = ids.length > 0 && !!getPost(ids[0]) // 트윗 문장이 불러와졌는지

  // 발음 묶음: 이 타임라인에 많이 나오는 Day만 받는다 (저장함처럼 여러 Day가 조금씩 섞인 곳은 단어별 파일로)
  useEffect(() => {
    const n = new Map<number, number>()
    for (const id of ids) {
      const d = Number(id.slice(1, 3))
      n.set(d, (n.get(d) ?? 0) + 1)
    }
    for (const [d, c] of n) if (c >= 20) loadDayAudio(d)
  }, [ids])

  // 문장이 다 불러와진 뒤 한 번만 위치 복원 (짧게 그려진 상태에서 복원하면 엉뚱한 곳으로 감)
  useEffect(() => {
    if (!ready || restored.current) return
    restored.current = true
    if (!startAt) return
    const el = ref.current?.querySelector(`[data-idx="${startAt}"]`)
    if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - HEADER)
  }, [ready, startAt])

  // 스크롤 위치 추적: 사용자가 실제로 스크롤할 때만
  useEffect(() => {
    if (!ready) return
    let raf = 0
    let last = -1
    let ended = false
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const root = ref.current
        if (!root || !restored.current) return
        const items = root.querySelectorAll<HTMLElement>('[data-idx]')
        let top = 0
        for (const el of items) {
          if (el.getBoundingClientRect().bottom > HEADER) {
            top = Number(el.dataset.idx)
            break
          }
        }
        if (top !== last) {
          last = top
          onPosition?.(top)
        }
        const nearEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 400
        if (nearEnd && !ended) {
          ended = true
          onEnd?.()
        }
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [ready, onPosition, onEnd])

  return (
    <div ref={ref}>
      {ids.map((id, i) => (
        <div key={id} data-idx={i}>
          <Tweet
            word={WORD.get(id)!}
            post={getPost(id)}
            hide={hide}
            liked={liked.includes(id)}
            marked={marked.includes(id)}
            onLike={() => onLike(id)}
            onMark={() => onMark(id)}
            rate={rate}
            context={context?.(id)}
          />
        </div>
      ))}
    </div>
  )
}
