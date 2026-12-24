import { useRef, useSyncExternalStore } from 'react'
import { addDays, diffDays, todayStr, weekKey } from './date'
import { DAYS, LAST_DAY, WORD, wordsOfDay } from './data'
import { grade, isDue, isLeech, newCard, type Card } from './srs'
import { hash, rng, shuffle } from './rand'
import { ALL_QTYPES, type QType } from './quiz'

export type Phase = 'p1' | 'p2' | 'p3' | 'quiz' | 'done'

export type QuizRun = {
  queue: string[] // 남은 출제 순서 (틀리면 뒤에 다시 붙음)
  total: number
  graded: Record<string, boolean> // 첫 시도 결과
  attempts: Record<string, number>
  correct: number
  combo: number
  maxCombo: number
}

export type DayRun = {
  phase: Phase
  liked: string[]
  marked: string[]
  quiz?: QuizRun
  startedOn: string
  doneOn?: string
  scroll?: Partial<Record<Phase, number>>
}

export type ReviewRun = QuizRun & { date: string }

export type State = {
  v: 1
  cards: Record<string, Card>
  bookmarks: Record<string, true>
  memos: Record<string, string>
  days: Record<number, DayRun>
  review?: ReviewRun
  streak: { count: number; last?: string; best: number }
  xp: number
  log: Record<string, { rev: number; ok: number; nw: number }>
  wrong: { d: string; id: string }[]
  boss: { week?: string; best: number; last?: number }
  settings: {
    autoSpeak: boolean
    rate: number
    dateOffset: number
    theme: 'dark' | 'light' | 'system'
    /** 퀴즈에 낼 문제 종류 (최소 1개) */
    quizTypes: QType[]
    /** 퀴즈 제한 시간(초). 0이면 제한 없음. 떠올리기·고르기에 각각 적용, 스펠링은 항상 제한 없음 */
    quizTime: 0 | 3 | 5 | 7
  }
}

const REAL_KEY = 'voca-timeline-v1'
// 시연 모드: 진짜 진도(REAL_KEY)는 손대지 않고 시연용 진도를 따로 저장한다. 이 키가 있으면 시연 중.
const DEMO_KEY = 'voca-timeline-demo'
let demo = typeof localStorage !== 'undefined' && localStorage.getItem(DEMO_KEY) !== null
const key = () => (demo ? DEMO_KEY : REAL_KEY)
export const isDemo = () => demo

function fresh(): State {
  return {
    v: 1,
    cards: {},
    bookmarks: {},
    memos: {},
    days: {},
    streak: { count: 0, best: 0 },
    xp: 0,
    log: {},
    wrong: [],
    boss: { best: 0 },
    settings: { autoSpeak: true, rate: 0.95, dateOffset: 0, theme: 'dark', quizTypes: [...ALL_QTYPES], quizTime: 0 },
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(key())
    if (raw) {
      const saved = JSON.parse(raw)
      const base = fresh()
      return sanitize({ ...base, ...saved, settings: { ...base.settings, ...saved.settings } })
    }
  } catch {
    /* 손상된 저장값은 무시 */
  }
  return fresh()
}

/** 단어 데이터에 없는 id(데이터 수정 후 남은 것)를 정리해서 흰 화면을 막는다 */
function sanitize(s: State): State {
  const ok = (id: string) => WORD.has(id)
  const pick = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o ?? {}).filter(([id]) => ok(id))) as Record<string, T>
  const days: State['days'] = {}
  for (const [d, r] of Object.entries(s.days ?? {})) {
    if (!r || typeof r !== 'object') continue
    const quiz = r.quiz ? { ...r.quiz, queue: r.quiz.queue.filter(ok) } : undefined
    days[Number(d)] = { ...r, liked: (r.liked ?? []).filter(ok), marked: (r.marked ?? []).filter(ok), quiz }
    // 퀴즈 큐가 비었는데 끝나지 않은 상태면 다시 만들게 한다
    if (r.phase === 'quiz' && quiz && quiz.queue.length === 0) days[Number(d)] = { ...days[Number(d)], quiz: undefined, phase: 'p3' }
  }
  const review = s.review ? { ...s.review, queue: s.review.queue.filter(ok) } : undefined
  return { ...s, cards: pick(s.cards), bookmarks: pick(s.bookmarks), memos: pick(s.memos), days, review, wrong: (s.wrong ?? []).filter((w) => ok(w.id)), streak: repairStreak(s) }
}

/** 연속 기록 기준을 바꾼 날. 이날까지는 학습 기록(log·Day 완료일)이 있는 날을 모두 인정해서 끊긴 연속 기록을 되살린다. */
export const STREAK_RULE_FROM = '2026-12-20'

/**
 * 예전 기준(Day를 끝내야만 하루 인정)으로 끊긴 연속 기록을 되살린다.
 * 지금 기록이 덮는 날짜 + 기준일까지 학습 기록이 있는 날짜를 합쳐 다시 센다. 기록을 늘리기만 하고 줄이지 않는다.
 */
export function repairStreak(s: Pick<State, 'streak' | 'log' | 'days'>): State['streak'] {
  const cur = s.streak ?? { count: 0, best: 0 }
  const active = new Set<string>()
  for (const [d, x] of Object.entries(s.log ?? {})) if (d <= STREAK_RULE_FROM && x && x.rev + x.ok + x.nw > 0) active.add(d)
  for (const r of Object.values(s.days ?? {})) if (r?.doneOn && r.doneOn <= STREAK_RULE_FROM) active.add(r.doneOn)
  if (active.size === 0) return cur
  if (cur.last) for (let i = 0; i < Math.min(cur.count, 3660); i++) active.add(addDays(cur.last, -i))
  const dates = [...active].sort()
  let run = 0
  let longest = 0
  let prev: string | undefined
  for (const d of dates) {
    run = prev && diffDays(d, prev) === 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    prev = d
  }
  const last = dates[dates.length - 1]
  if (last === cur.last && run === cur.count && Math.max(cur.best, longest) === cur.best) return cur
  return { count: run, last, best: Math.max(cur.best, longest) }
}

let state: State = typeof localStorage === 'undefined' ? fresh() : load()
const subs = new Set<() => void>()
let saveTimer: ReturnType<typeof setTimeout> | undefined

export function getState() {
  return state
}

function flush() {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (typeof localStorage !== 'undefined') localStorage.setItem(key(), JSON.stringify(state))
}

export function setState(fn: (s: State) => State) {
  state = fn(state)
  subs.forEach((f) => f())
  clearTimeout(saveTimer)
  if (typeof localStorage !== 'undefined') saveTimer = setTimeout(flush, 150)
}

if (typeof window !== 'undefined') {
  // 앱을 닫거나 다른 앱으로 넘어갈 때 바로 저장
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush()
    else refreshToday()
  })
  window.addEventListener('focus', refreshToday)
  // 다른 탭에서 저장하면 이 탭도 같은 진도로 맞춘다 (덮어쓰기 방지)
  window.addEventListener('storage', (e) => {
    if (e.key !== key() || !e.newValue) return
    try {
      const base = fresh()
      const saved = JSON.parse(e.newValue)
      state = sanitize({ ...base, ...saved, settings: { ...base.settings, ...saved.settings } })
      subs.forEach((f) => f())
    } catch {
      /* 무시 */
    }
  })
  // 자정이 지나면 '오늘'을 다시 계산
  setInterval(refreshToday, 60_000)
}

let lastDay = typeof window !== 'undefined' ? todayStr(0) : ''
/** 날짜가 바뀌었으면 구독자에게 알려 화면의 '오늘'을 갱신 */
export function refreshToday() {
  const t = todayStr(0)
  if (t === lastDay) return
  lastDay = t
  state = { ...state }
  subs.forEach((f) => f())
}

function subscribe(cb: () => void) {
  subs.add(cb)
  return () => {
    subs.delete(cb)
  }
}

/** 선택자 결과를 상태가 바뀔 때만 다시 계산 (배열/객체를 돌려줘도 안전) */
export function useStore<T>(sel: (s: State) => T): T {
  const cache = useRef<{ v: T } | null>(null)
  return useSyncExternalStore(subscribe, () => {
    const v = sel(state)
    if (cache.current && shallowEqual(cache.current.v, v)) return cache.current.v
    cache.current = { v }
    return v
  })
}

function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
  return false
}

export const today = (s: State = state) => todayStr(s.settings.dateOffset)

// ───────────── 파생 값 ─────────────

/** 아직 끝내지 않은 가장 앞 Day (모두 끝났으면 null) */
export function currentDay(s: State): number | null {
  for (const d of DAYS) if (s.days[d.day]?.phase !== 'done') return d.day
  return null
}

export function doneToday(s: State): number[] {
  const t = today(s)
  return Object.entries(s.days)
    .filter(([, r]) => r.doneOn === t)
    .map(([d]) => Number(d))
}

export function dueIds(s: State): string[] {
  const t = today(s)
  return Object.entries(s.cards)
    .filter(([, c]) => isDue(c, t))
    .map(([id]) => id)
}

export function reviewRemaining(s: State): number {
  const r = s.review
  if (r && r.date === today(s)) return r.queue.length
  return dueIds(s).length
}

export function weekWrong(s: State): string[] {
  const t = today(s)
  return [...new Set(s.wrong.filter((w) => diffDays(t, w.d) < 7).map((w) => w.id))]
}

export function leeches(s: State): string[] {
  return Object.entries(s.cards)
    .filter(([, c]) => isLeech(c))
    .map(([id]) => id)
}

export function bossAvailable(s: State) {
  return weekWrong(s).length >= 5 && s.boss.week !== weekKey(today(s))
}

export const level = (xp: number) => Math.floor(Math.sqrt(xp / 120)) + 1

// ───────────── 공통 액션 ─────────────

function bumpLog(s: State, key: 'rev' | 'ok' | 'nw', n = 1): State['log'] {
  const t = today(s)
  const cur = s.log[t] ?? { rev: 0, ok: 0, nw: 0 }
  return { ...s.log, [t]: { ...cur, [key]: cur[key] + n } }
}

function touchStreak(s: State): State['streak'] {
  const t = today(s)
  if (s.streak.last === t) return s.streak
  const cont = s.streak.last && diffDays(t, s.streak.last) === 1
  const count = cont ? s.streak.count + 1 : 1
  return { count, last: t, best: Math.max(s.streak.best, count) }
}

/** 오늘 이미 연속 기록이 끊겼는지 표시용 */
export function streakAlive(s: State) {
  if (!s.streak.last) return false
  return diffDays(today(s), s.streak.last) <= 1
}

export function toggleBookmark(id: string) {
  setState((s) => {
    const b = { ...s.bookmarks }
    if (b[id]) delete b[id]
    else b[id] = true
    return { ...s, bookmarks: b }
  })
}

export function setMemo(id: string, memo: string) {
  setState((s) => ({ ...s, memos: { ...s.memos, [id]: memo } }))
}

export function setSettings(p: Partial<State['settings']>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...p } }))
}

// ───────────── 오늘의 Day (타임라인 3회차 → 멘션 퀴즈) ─────────────

export function startDay(day: number) {
  setState((s) => {
    if (s.days[day]) return s
    return { ...s, days: { ...s.days, [day]: { phase: 'p1', liked: [], marked: [], startedOn: today(s) } } }
  })
}

function patchDay(day: number, fn: (r: DayRun, s: State) => Partial<DayRun>) {
  setState((s) => {
    const r = s.days[day]
    if (!r) return s
    return { ...s, days: { ...s.days, [day]: { ...r, ...fn(r, s) } } }
  })
}

export function toggleLike(day: number, id: string) {
  patchDay(day, (r) => ({ liked: r.liked.includes(id) ? r.liked.filter((x) => x !== id) : [...r.liked, id] }))
}

export function toggleMark(day: number, id: string) {
  setState((s) => {
    const r = s.days[day]
    if (!r) return s
    const on = !r.marked.includes(id)
    const bookmarks = { ...s.bookmarks }
    if (on) bookmarks[id] = true
    else delete bookmarks[id]
    return { ...s, bookmarks, days: { ...s.days, [day]: { ...r, marked: on ? [...r.marked, id] : r.marked.filter((x) => x !== id) } } }
  })
}

const SCROLL_KEY = 'voca-timeline-scroll'
let scrollTimer: ReturnType<typeof setTimeout> | undefined
const scrollMap: Record<string, number> = (() => {
  try {
    return JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(SCROLL_KEY)) || '{}')
  } catch {
    return {}
  }
})()
/** 시연 중 이어보기 위치는 메모리에만 (진짜 이어보기 위치 보호) */
let demoScroll: Record<string, number> = {}
/** 이어보기 위치: 리렌더 없이 따로 저장 */
export function saveScroll(day: number, phase: Phase, idx: number) {
  if (demo) {
    demoScroll[`${day}-${phase}`] = idx
    return
  }
  scrollMap[`${day}-${phase}`] = idx
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => typeof localStorage !== 'undefined' && localStorage.setItem(SCROLL_KEY, JSON.stringify(scrollMap)), 400)
}
export function getScroll(day: number, phase: Phase): number | undefined {
  if (demo) return demoScroll[`${day}-${phase}`]
  return scrollMap[`${day}-${phase}`] ?? state.days[day]?.scroll?.[phase]
}

/** 회차별 피드 순서 */
export function feedOrder(day: number, phase: Phase, r: DayRun): string[] {
  const ids = wordsOfDay(day).map((w) => w.id)
  if (phase === 'p1') return ids
  if (phase === 'p2') return shuffle(ids, rng(hash(`p2-${day}`)))
  // 3회차: 북마크(헷갈려요)한 단어만. 없으면 바로 퀴즈로
  return shuffle(
    ids.filter((id) => r.marked.includes(id)),
    rng(hash(`p3-${day}`)),
  )
}

export function advancePhase(day: number) {
  setState((s) => {
    const r = s.days[day]
    if (!r) return s
    let p: Partial<DayRun> = {}
    if (r.phase === 'p1') p = { phase: 'p2' }
    else if (r.phase === 'p2') {
      const p3 = feedOrder(day, 'p3', r)
      p = p3.length ? { phase: 'p3' } : { phase: 'quiz', quiz: makeQuiz(day) }
    } else if (r.phase === 'p3') p = { phase: 'quiz', quiz: makeQuiz(day) }
    else return s
    // 회차 하나를 끝내면 그날 연속 기록 인정 (Day 하나를 하루에 다 하기엔 많아서)
    return { ...s, streak: touchStreak(s), days: { ...s.days, [day]: { ...r, ...p } } }
  })
}

export function makeQuiz(day: number): QuizRun {
  const ids = shuffle(wordsOfDay(day).map((w) => w.id))
  return { queue: ids, total: ids.length, graded: {}, attempts: {}, correct: 0, combo: 0, maxCombo: 0 }
}

function stepQuiz<T extends QuizRun>(q: T, id: string, correct: boolean): T {
  const first = !(id in q.graded)
  const rest = q.queue.filter((x, i) => !(x === id && i === 0))
  const combo = correct ? q.combo + 1 : 0
  return {
    ...q,
    queue: correct ? rest : [...rest, id],
    graded: first ? { ...q.graded, [id]: correct } : q.graded,
    attempts: { ...q.attempts, [id]: (q.attempts[id] ?? 0) + 1 },
    correct: q.correct + (first && correct ? 1 : 0),
    combo,
    maxCombo: Math.max(q.maxCombo, combo),
  }
}

export function answerDayQuiz(day: number, id: string, correct: boolean, attempt?: number) {
  setState((s) => {
    const r = s.days[day]
    if (!r?.quiz || r.quiz.queue[0] !== id) return s
    if (attempt !== undefined && (r.quiz.attempts[id] ?? 0) !== attempt) return s
    const first = !(id in r.quiz.graded)
    const quiz = stepQuiz(r.quiz, id, correct)
    const xp = s.xp + (correct ? (first ? 10 : 4) + Math.min(quiz.combo, 10) : 0)
    const wrong = !correct && first ? [...s.wrong, { d: today(s), id }].slice(-600) : s.wrong
    let next: State = { ...s, xp, wrong, days: { ...s.days, [day]: { ...r, quiz } } }
    if (quiz.queue.length === 0) next = finishDay(next, day)
    return next
  })
}

/** 방금 끝낸 시각 (축하 효과용) */
export const justFinished = { at: 0 }

function finishDay(s: State, day: number): State {
  justFinished.at = Date.now()
  const r = s.days[day]
  const t = today(s)
  const cards = { ...s.cards }
  const bookmarks = { ...s.bookmarks }
  for (const w of wordsOfDay(day)) {
    const firstTry = r.quiz?.graded[w.id] ?? false
    const known = r.liked.includes(w.id) && !r.marked.includes(w.id)
    if (!cards[w.id]) cards[w.id] = newCard(t, { known, firstTry })
  }
  return {
    ...s,
    cards,
    bookmarks,
    xp: s.xp + 100,
    log: bumpLog(s, 'nw', wordsOfDay(day).length),
    streak: touchStreak(s),
    days: { ...s.days, [day]: { ...r, phase: 'done', doneOn: t } },
  }
}

// ───────────── 복습 알림 ─────────────

export function ensureReview() {
  setState((s) => {
    const t = today(s)
    if (s.review?.date === t) return s
    const ids = dueIds(s)
    // 약점 단어를 앞쪽에, 나머지는 섞어서
    const lee = shuffle(ids.filter((id) => isLeech(s.cards[id])))
    const rest = shuffle(ids.filter((id) => !isLeech(s.cards[id])))
    const queue = [...lee, ...rest]
    return { ...s, review: { date: t, queue, total: queue.length, graded: {}, attempts: {}, correct: 0, combo: 0, maxCombo: 0 } }
  })
}

export function answerReview(id: string, correct: boolean, attempt?: number) {
  setState((s) => {
    const r = s.review
    if (!r || r.queue[0] !== id) return s
    if (attempt !== undefined && (r.attempts[id] ?? 0) !== attempt) return s
    const first = !(id in r.graded)
    const review = stepQuiz(r, id, correct)
    let { cards, wrong, bookmarks } = s
    if (first && s.cards[id]) {
      const c = grade(s.cards[id], correct, today(s))
      cards = { ...cards, [id]: c }
      if (!correct) wrong = [...wrong, { d: today(s), id }].slice(-600)
      if (isLeech(c) && !bookmarks[id]) bookmarks = { ...bookmarks, [id]: true }
    }
    let log = s.log
    if (first) {
      log = bumpLog(s, 'rev')
      if (correct) log = bumpLog({ ...s, log }, 'ok')
    }
    const xp = s.xp + (correct ? (first ? 6 : 2) + Math.min(review.combo, 10) : 0)
    const next: State = { ...s, review, cards, wrong, bookmarks, log, xp }
    // 오늘 복습을 다 끝내면 그날 연속 기록 인정
    if (review.queue.length === 0) next.streak = touchStreak(next)
    return next
  })
}

// ───────────── 보스 스레드 ─────────────

/** 보스전 종료: 틀린 단어는 내일 복습 멘션으로 다시 */
export function finishBoss(score: number, missed: string[] = []) {
  setState((s) => {
    const t = today(s)
    const cards = { ...s.cards }
    for (const id of missed) if (cards[id]) cards[id] = { ...cards[id], stage: 1, due: addDays(t, 1) }
    return {
      ...s,
      cards,
      xp: s.xp + score * 5,
      boss: { week: weekKey(t), best: Math.max(s.boss.best, score), last: score },
    }
  })
}

// ───────────── 백업 ─────────────

export function exportJson(): string {
  return JSON.stringify({ app: 'voca-timeline', exportedAt: new Date().toISOString(), state }, null, 0)
}

export function importJson(text: string) {
  const data = JSON.parse(text)
  const s = data?.state
  if (!s || s.v !== 1 || typeof s.cards !== 'object') throw new Error('보카 타임라인 백업 파일이 아니에요')
  if (typeof s.days !== 'object' || typeof s.bookmarks !== 'object') throw new Error('백업 파일 형식이 올바르지 않아요')
  const base = fresh()
  setState(() => sanitize({ ...base, ...s, settings: { ...base.settings, ...s.settings, dateOffset: 0 } }))
  flush()
}

/** 상태 변경 구독 (서버 동기화용, React 밖에서) */
export const onStateChange = subscribe

/** 서버에서 받은 진도로 통째로 교체 (형식이 이상하면 예외) */
export function replaceState(raw: unknown) {
  const s = raw as Partial<State> | null
  if (!s || s.v !== 1 || typeof s.cards !== 'object' || typeof s.days !== 'object') throw new Error('진도 형식이 올바르지 않아요')
  const base = fresh()
  // 개발용 날짜 이동은 기기마다 따로
  setState((cur) => sanitize({ ...base, ...s, settings: { ...base.settings, ...s.settings, dateOffset: cur.settings.dateOffset } } as State))
  flush()
}

export function resetAll() {
  if (demo) {
    demoScroll = {}
    return setState(() => ({ ...fresh(), settings: state.settings }))
  }
  for (const k of Object.keys(scrollMap)) delete scrollMap[k]
  if (typeof localStorage !== 'undefined') localStorage.removeItem(SCROLL_KEY)
  setState(() => fresh())
}

/** 개발용: 날짜를 n일 이동 */
export function shiftDate(n: number) {
  setSettings({ dateOffset: state.settings.dateOffset + n })
}

// ───────────── 시연 모드 ─────────────

/** 시연 시작: 진짜 진도를 저장해 두고 시연용 진도로 바꾼다 */
export function enterDemo(next: State) {
  if (!demo) {
    flush() // 진짜 진도를 REAL_KEY에 확실히 남긴다
    demo = true
  }
  demoScroll = {}
  state = { ...next, settings: { ...state.settings } }
  subs.forEach((f) => f())
  flush()
}

/** 시연 중 진도 바꾸기 (화면 이동용) */
export function setDemoState(next: State) {
  if (!demo) return enterDemo(next)
  demoScroll = {}
  state = { ...next, settings: { ...state.settings } }
  subs.forEach((f) => f())
  flush()
}

/** 시연 끝: 시연용 진도를 지우고 진짜 진도로 돌아온다 */
export function exitDemo() {
  if (!demo) return
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (typeof localStorage !== 'undefined') localStorage.removeItem(DEMO_KEY)
  demo = false
  state = typeof localStorage === 'undefined' ? fresh() : load()
  subs.forEach((f) => f())
}

export const _internal = { fresh, stepQuiz, addDays, WORD, LAST_DAY }

// 개발 모드에서만: 브라우저 콘솔/점검용 손잡이 (배포본에는 포함 안 됨)
if (import.meta.env?.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __store: unknown }).__store = { getState, setState, advancePhase, answerDayQuiz, answerReview, currentDay, setSettings }
}
