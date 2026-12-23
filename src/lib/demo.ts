import { useEffect, useState } from 'react'
import { useAccount } from './account'
import { addDays } from './date'
import { LAST_DAY, wordsOfDay } from './data'
import { hash, rng, shuffle } from './rand'
import { LEECH_LAPSES, newCard } from './srs'
import { getState, justFinished, makeQuiz, today, type QuizRun, type State } from './store'

// 시연 계정 전용 시연 모드: 진도 제한 없이 원하는 화면을 바로 보여 주기 위한 가짜 진도를 만든다.

/** 시연 전용 계정 이메일의 SHA-256 (이메일 자체를 코드에 남기지 않으려고 해시로 비교). 일반 계정에는 시연 메뉴가 없다 */
const ADMIN_HASHES = new Set(['d0ad542450e5cf547313b910fb9708b44ef15cfd15143fa19dba023be1e6aebf'])
/** 테스트 주소(운영 반영 전 확인용). 여기서는 로그인 없이도 관리자 모드(시연 메뉴·관리자 전용 기능)가 켜진다 */
const TEST_HOST = 'voca-timeline-test.vercel.app'
const DEV =
  import.meta.env?.DEV ||
  (typeof location !== 'undefined' && (location.hostname === TEST_HOST || new URLSearchParams(location.search).has('dev')))

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 인증된 시연 계정으로 로그인했을 때만 true (개발 환경 여부와 상관없이 진짜 계정만) */
export function useIsAdminAccount(): boolean {
  const { email, emailVerified } = useAccount()
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let live = true
    if (!email || !emailVerified || !crypto?.subtle) setOk(false)
    else void sha256(email.trim().toLowerCase()).then((h) => live && setOk(ADMIN_HASHES.has(h)))
    return () => {
      live = false
    }
  }, [email, emailVerified])
  return ok
}

/** 시연 메뉴를 보여 줄지: 시연 계정이거나 개발 환경 */
export function useIsAdmin(): boolean {
  return useIsAdminAccount() || !!DEV
}

export type DemoStage = 'p1' | 'p2' | 'p3' | 'quiz' | 'done' | 'all'

/** 이미 끝낸 퀴즈 결과 (첫 시도 정답률 약 85%) */
function finishedQuiz(ids: string[], r: () => number): QuizRun {
  const graded: Record<string, boolean> = {}
  const attempts: Record<string, number> = {}
  let correct = 0
  let combo = 0
  let maxCombo = 0
  for (const id of shuffle(ids, r)) {
    const ok = r() < 0.85
    graded[id] = ok
    attempts[id] = ok ? 1 : 2
    if (ok) correct++
    combo = ok ? combo + 1 : 0
    maxCombo = Math.max(maxCombo, combo)
  }
  return { queue: [], total: ids.length, graded, attempts, correct, combo: 0, maxCombo }
}

/**
 * 시연용 진도: Day 1 ~ (day-1)은 어제까지 끝냈고, day는 stage 단계에 있는 상태.
 * 복습 멘션 12개(그중 약점 4개), 이번 주 틀린 단어 8개(보스전 열림), 연속 기록이 채워져 있다.
 */
export function demoState(day: number, stage: DemoStage): State {
  const base = getState()
  const t = today(base)
  const r = rng(hash(`demo-${day}-${stage}`))
  const doneUpTo = stage === 'all' ? LAST_DAY : day - 1
  const days: State['days'] = {}
  const cards: State['cards'] = {}
  const bookmarks: State['bookmarks'] = {}
  const log: State['log'] = {}
  let xp = 0

  const finish = (d: number, on: string) => {
    const ids = wordsOfDay(d).map((w) => w.id)
    const sh = shuffle(ids, r)
    const marked = sh.slice(0, 8)
    const liked = sh.slice(8, 8 + Math.floor(ids.length * 0.4))
    const quiz = finishedQuiz(ids, r)
    days[d] = { phase: 'done', liked, marked, quiz, startedOn: on, doneOn: on }
    for (const id of ids) cards[id] = newCard(on, { known: liked.includes(id), firstTry: quiz.graded[id] })
    for (const id of marked) bookmarks[id] = true
    log[on] = { rev: 10 + Math.floor(r() * 30), ok: 8 + Math.floor(r() * 20), nw: ids.length }
    xp += 100 + quiz.correct * 12
  }

  // 끝낸 Day는 하루에 하나씩, 어제가 마지막 (오늘 끝낸 Day가 있으면 홈이 '완료' 화면이 되므로)
  for (let d = 1; d <= doneUpTo; d++) finish(d, addDays(t, d - doneUpTo - 1))

  // 복습: 전부 며칠 뒤로 미뤄 두고, 12개만 오늘 묻게 (그중 4개는 약점)
  const learned = Object.keys(cards)
  for (const id of learned) cards[id] = { ...cards[id], due: addDays(t, 1 + Math.floor(r() * 6)) }
  const dueNow = shuffle(learned, r).slice(0, 12)
  dueNow.forEach((id, i) => {
    cards[id] = { ...cards[id], due: t, ...(i < 4 ? { stage: 1, lapses: LEECH_LAPSES, reps: cards[id].reps + LEECH_LAPSES } : {}) }
  })
  // 이번 주 틀린 단어 → 보스전
  const wrong = shuffle(learned, r)
    .slice(0, 8)
    .map((id, i) => ({ d: addDays(t, -(i % 3) - 1), id }))

  const streakDays = doneUpTo
  let streak: State['streak'] = streakDays ? { count: streakDays, last: addDays(t, -1), best: streakDays } : { count: 0, best: 0 }

  // 오늘의 Day
  if (stage !== 'all') {
    const ids = wordsOfDay(day).map((w) => w.id)
    const sh = shuffle(ids, r)
    const marked = stage === 'p1' ? [] : sh.slice(0, 8)
    const liked = stage === 'p1' ? [] : sh.slice(8, 8 + Math.floor(ids.length * 0.4))
    if (stage === 'done') {
      finish(day, t)
      streak = { count: streakDays + 1, last: t, best: streakDays + 1 }
      justFinished.at = Date.now() // 축하 효과
    } else {
      const phase = stage
      days[day] = { phase, liked, marked, startedOn: t, ...(phase === 'quiz' ? { quiz: makeQuiz(day) } : {}) }
      for (const id of marked) bookmarks[id] = true
    }
  }

  return {
    ...base,
    cards,
    bookmarks,
    memos: {},
    days,
    review: undefined,
    streak,
    xp,
    log,
    wrong,
    boss: { best: 0 },
  }
}
