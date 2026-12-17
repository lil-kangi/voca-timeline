import { useSyncExternalStore } from 'react'
import { getIdToken } from './account'
import { getState, onStateChange, replaceState, resetAll } from './store'

// 로그인한 계정 기준 서버 동기화
// - 진도가 바뀌면 잠시 뒤 서버에 올리고, 앱을 열거나 다시 볼 때마다 서버를 먼저 확인한다.
// - 충돌은 '마지막으로 바꾼 쪽이 이김'.

const META_KEY = 'voca-timeline-sync'
const API = '/api/sync'

type Meta = { userId: string; changedAt: number; pushedAt: number }
type Saved = { updatedAt: number; state: unknown }
export type SyncStatus = { syncedAt: number; busy: boolean; error: boolean }

let meta: Meta | null = readMeta()
let lastJson = ''
let applying = false
let checkTimer: ReturnType<typeof setTimeout> | undefined
let pushing: Promise<void> | null = null
let lastPull = 0
let listening = false
let status: SyncStatus = { syncedAt: 0, busy: false, error: false }
const subs = new Set<() => void>()

function readMeta(): Meta | null {
  try {
    const m = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(META_KEY)) || 'null')
    return m && typeof m.userId === 'string' ? m : null
  } catch {
    return null
  }
}

function setStatus(p: Partial<SyncStatus>) {
  status = { ...status, ...p }
  subs.forEach((f) => f())
}

function saveMeta() {
  if (meta) localStorage.setItem(META_KEY, JSON.stringify(meta))
  else localStorage.removeItem(META_KEY)
}

function hasProgress() {
  const s = getState()
  return Object.keys(s.days).length > 0 || Object.keys(s.cards).length > 0
}

async function authed(init: RequestInit = {}): Promise<Response | null> {
  const token = await getIdToken().catch(() => null)
  if (!token) return null
  return fetch(API, { ...init, cache: 'no-store', headers: { ...init.headers, authorization: `Bearer ${token}` } })
}

function adopt(saved: Saved) {
  if (!meta) return
  applying = true
  try {
    replaceState(saved.state)
  } finally {
    applying = false
  }
  lastJson = JSON.stringify(getState())
  meta.changedAt = meta.pushedAt = saved.updatedAt
  saveMeta()
  setStatus({ syncedAt: Date.now(), error: false })
}

/** 로컬 상태가 진짜 바뀌었는지 확인 (날짜 갱신처럼 내용이 같은 알림은 무시) */
function checkChange() {
  clearTimeout(checkTimer)
  checkTimer = undefined
  if (!meta) return
  const json = JSON.stringify(getState())
  if (json === lastJson) return
  lastJson = json
  meta.changedAt = Date.now()
  saveMeta()
  void push()
}

async function push(): Promise<void> {
  if (pushing) {
    await pushing
    if (!meta || meta.changedAt <= meta.pushedAt) return
  }
  // 한 번도 올린 적 없는 빈 진도는 올리지 않는다 (초기화는 올려서 서버도 비운다)
  if (!meta || meta.changedAt <= meta.pushedAt || (!hasProgress() && meta.pushedAt === 0)) return
  const m = meta
  const updatedAt = m.changedAt
  pushing = (async () => {
    setStatus({ busy: true })
    try {
      const body = JSON.stringify({ updatedAt, state: getState() })
      const res = await authed({ method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 60_000 })
      if (!res) return
      if (meta !== m) return // 그 사이 로그아웃
      if (res.status === 409) adopt(await res.json())
      else if (res.ok) {
        m.pushedAt = Math.max(m.pushedAt, updatedAt)
        saveMeta()
        setStatus({ syncedAt: Date.now(), error: false })
      } else setStatus({ error: true })
    } catch {
      setStatus({ error: true })
    } finally {
      setStatus({ busy: false })
    }
  })()
  await pushing
  pushing = null
}

/** 서버 확인: 서버가 더 최근이면 받아오고, 이 기기가 더 최근이면 올린다 */
async function pull(force = false) {
  if (!meta) return
  if (!force && Date.now() - lastPull < 10_000) return
  lastPull = Date.now()
  if (checkTimer) checkChange()
  setStatus({ busy: true })
  try {
    const res = await authed()
    if (!res) return
    if (res.status === 404) {
      // 계정에 저장된 진도가 없다: 이 기기의 진도를 계정의 첫 진도로 올린다
      if (meta.pushedAt === 0 && meta.changedAt === 0 && hasProgress()) {
        meta.changedAt = Date.now()
        saveMeta()
      }
      await push()
    }
    else if (!res.ok) setStatus({ error: true })
    else {
      const saved: Saved = await res.json()
      if (saved.updatedAt > meta.changedAt) adopt(saved)
      else {
        setStatus({ syncedAt: Date.now(), error: false })
        await push()
      }
    }
  } catch {
    setStatus({ error: true })
  } finally {
    setStatus({ busy: false })
  }
}

function listen() {
  if (listening) return
  listening = true
  onStateChange(() => {
    if (applying || !meta) return
    clearTimeout(checkTimer)
    checkTimer = setTimeout(checkChange, 1500)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (checkTimer) checkChange()
      else void push()
    } else void pull()
  })
  window.addEventListener('focus', () => void pull())
  window.addEventListener('online', () => void pull(true))
}

/** 로그인 확인 후 호출 */
export function startSync(userId: string) {
  if (meta?.userId === userId && listening) return
  // Clerk → Firebase 이전: 예전 Clerk 계정(user_…)의 진도는 같은 사람 것이므로 지우지 않고 새 계정으로 넘긴다.
  // 서버도 이메일로 예전 진도를 찾아 붙여 주고, 둘 중 더 최근 것이 남는다.
  if (meta && meta.userId.startsWith('user_') && !userId.startsWith('user_')) {
    meta.userId = userId
    meta.pushedAt = 0
  }
  if (meta && meta.userId !== userId) {
    // 다른 계정의 진도가 남아 있으면 섞이지 않게 비운다
    meta = null
    resetAll()
  }
  // 처음 로그인하는 기기: 계정에 진도가 있으면 그걸 받고, 계정이 비어 있을 때만 이 기기의 진도를 올린다 (pull의 404 처리)
  meta ??= { userId, changedAt: 0, pushedAt: 0 }
  saveMeta()
  lastJson = JSON.stringify(getState())
  listen()
  void pull(true)
}

/** 로그아웃: 마지막 변경을 올리고, 이 기기의 진도를 지운다 */
export async function finishSync() {
  if (checkTimer) checkChange()
  await push().catch(() => {})
  meta = null
  saveMeta()
  resetAll()
  setStatus({ syncedAt: 0, error: false })
}

export function useSync(): SyncStatus {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => status,
  )
}
