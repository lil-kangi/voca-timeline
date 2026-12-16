import { useSyncExternalStore } from 'react'

let msg: string | null = null
const subs = new Set<() => void>()

export function toast(m: string | null) {
  msg = m
  subs.forEach((f) => f())
}

export function useToast() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => msg,
  )
}
