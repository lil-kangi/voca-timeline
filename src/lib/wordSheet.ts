import { useSyncExternalStore } from 'react'

/** 단어를 탭하면 뜨는 뜻 시트 (전역 1개) */
let current: string | null = null
const subs = new Set<() => void>()

export function openWord(id: string | null) {
  current = id
  subs.forEach((f) => f())
}

export function useWordSheet() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => current,
  )
}
