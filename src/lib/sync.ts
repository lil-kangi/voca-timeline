import { useSyncExternalStore } from 'react'
import { getIdToken } from './account'
import { listenBell, ringBell, stopBell } from './notify'
import { exitDemo, getState, isDemo, onStateChange, replaceState, resetAll } from './store'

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
/** 로그인 후 서버 진도를 한 번 확인하기 전에는 아무것도 올리지 않는다 (새 기기의 빈 진도가 계정 진도를 덮는 사고 방지) */
let checked = false
/** 진도 초기화·가져오기처럼 학습량이 줄어드는 저장을 일부러 할 때만 켠다 (서버가 그 외의 감소는 거절) */
let allowShrinkOnce = false
export function allowShrink() {
  allowShrinkOnce = true
}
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
  if (!meta || isDemo()) return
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
// 서버 저장은 모아서 한다: 바뀐 뒤 최대 2분 안에 한 번, 앱을 닫거나 다른 앱으로 넘어갈 때는 바로.
// (바뀔 때마다 올리면 퀴즈 한 번에 100번 넘게 저장돼서 서버 한도를 빨리 쓴다.
//  30초 → 2분: Upstash 무료 한도(한 달 50만 명령)로 감당하는 하루 사용자 약 65명 → 약 180명)
const PUSH_EVERY = 2 * 60_000
// 알림 벨(Firestore)이 막혔을 때를 대비한 예비 확인 간격. 평소엔 벨로 바로 받는다.
const PULL_EVERY = 5 * 60_000
let pushTimer: ReturnType<typeof setTimeout> | undefined
function schedulePush() {
  if (pushTimer) return
  pushTimer = setTimeout(() => {
    pushTimer = undefined
    void push()
  }, PUSH_EVERY)
}
/** 미뤄 둔 변경을 지금 바로 올린다 */
function flush(): Promise<void> {
  if (checkTimer) checkChange()
  clearTimeout(pushTimer)
  pushTimer = undefined
  return push()
}

function checkChange() {
  clearTimeout(checkTimer)
  checkTimer = undefined
  if (!meta || isDemo()) return
  const json = JSON.stringify(getState())
  if (json === lastJson) return
  lastJson = json
  meta.changedAt = Date.now()
  saveMeta()
  schedulePush()
}

async function push(): Promise<void> {
  if (isDemo()) return // 시연용 진도는 서버에 올리지 않는다
  if (pushing) {
    await pushing
    if (!meta || meta.changedAt <= meta.pushedAt) return
  }
  if (!checked) return
  // 한 번도 올린 적 없는 빈 진도는 올리지 않는다 (초기화는 올려서 서버도 비운다)
  if (!meta || meta.changedAt <= meta.pushedAt || (!hasProgress() && meta.pushedAt === 0)) return
  const m = meta
  const updatedAt = m.changedAt
  pushing = (async () => {
    setStatus({ busy: true })
    try {
      const shrink = allowShrinkOnce
      const body = JSON.stringify({ updatedAt, state: getState(), ...(shrink ? { allowShrink: true } : {}) })
      const res = await authed({ method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: body.length < 60_000 })
      if (!res) return
      if (meta !== m) return // 그 사이 로그아웃
      if (res.status === 409) adopt(await res.json())
      else if (res.ok) {
        if (shrink) allowShrinkOnce = false
        m.pushedAt = Math.max(m.pushedAt, updatedAt)
        void ringBell(m.userId, updatedAt) // 다른 기기에 '진도 바뀜' 알림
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
  if (!meta || isDemo()) return // 시연 중엔 서버 진도로 덮지 않는다
  if (!force && Date.now() - lastPull < 10_000) return
  lastPull = Date.now()
  if (checkTimer) checkChange()
  setStatus({ busy: true })
  try {
    const res = await authed()
    if (!res) return
    if (res.status === 404) {
      checked = true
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
      const first = !checked && meta.pushedAt === 0
      checked = true
      // 이 계정으로 처음 맞추는 기기는 무조건 계정 진도를 받는다 (기기에서 방금 생긴 새 진도가 더 '최근'이어도)
      if (first || saved.updatedAt > meta.changedAt) adopt(saved)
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
    if (document.visibilityState === 'hidden') void flush()
    else void pull()
  })
  window.addEventListener('pagehide', () => void flush())
  window.addEventListener('focus', () => void pull())
  window.addEventListener('online', () => void pull(true))
  // 예비: 알림 벨이 안 될 때도 화면을 켜 둔 기기가 언젠가는 받게 (보이는 동안 5분마다)
  setInterval(() => {
    if (document.visibilityState === 'visible') void pull()
  }, PULL_EVERY)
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
    exitDemo()
    meta = null
    resetAll()
  }
  // 처음 로그인하는 기기: 계정에 진도가 있으면 그걸 받고, 계정이 비어 있을 때만 이 기기의 진도를 올린다 (pull의 404 처리)
  meta ??= { userId, changedAt: 0, pushedAt: 0 }
  saveMeta()
  lastJson = JSON.stringify(getState())
  checked = false
  listen()
  // 다른 기기가 진도를 저장하면 바로 받는다 (내가 올린 것·이미 받은 것은 무시)
  void listenBell(userId, (t) => {
    if (!meta || meta.userId !== userId || isDemo() || t <= meta.changedAt) return
    void pull(true)
  })
  void pull(true)
}

/** 로그아웃: 마지막 변경을 올리고, 이 기기의 진도를 지운다 */
export async function finishSync() {
  exitDemo() // 시연 중이었으면 진짜 진도로 돌아와서 마지막 변경을 올리고 지운다
  await flush().catch(() => {})
  stopBell()
  meta = null
  checked = false
  saveMeta()
  resetAll()
  setStatus({ syncedAt: 0, error: false })
}

/** 시연 모드로 들어가기 전에: 아직 안 올린 진짜 진도 변경을 먼저 올린다 */
export async function flushBeforeDemo() {
  await flush().catch(() => {})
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
