import { WORD, WORDS, plainMeaning, wordsOfDay, type Post, type Word } from './data'
import { shuffle } from './rand'
import type { Card } from './srs'

export type QType = 'meaning' | 'reverse' | 'listen' | 'spell' | 'blank'
/** 쉬운 것부터 (다시 나온 문제·대체할 때 앞쪽부터 씀) */
export const ALL_QTYPES: QType[] = ['meaning', 'listen', 'reverse', 'blank', 'spell']

export type Question = {
  id: string
  type: QType
  word: Word
  options: string[] // 보기 (spell은 빈 배열)
  answer: string
  accept?: string[] // spell 정답 허용 목록
  blankSentence?: string
}

export const QLABEL: Record<QType, string> = {
  meaning: '뜻 고르기',
  reverse: '영단어 고르기',
  listen: '듣고 고르기',
  spell: '철자 쓰기',
  blank: '빈칸 채우기',
}

function spellAnswers(w: Word): string[] | null {
  const base = w.word.replace(/\(=.*?\)/g, '').trim()
  if (!/^[A-Za-z()\-]+$/.test(base) || base.replace(/[()]/g, '').length > 14) return null
  const a = base.replace(/[()]/g, '').toLowerCase() // (re)pave → repave
  const b = base.replace(/\(.*?\)/g, '').toLowerCase() // (re)pave → pave
  return [...new Set([a, b])].filter(Boolean)
}

export const canSpell = (w: Word) => spellAnswers(w) !== null

function blankable(post?: Post) {
  // 예문이 있고, 강조 단어 외에 문장이 있어야 함(대체 트윗은 단어뿐이라 제외)
  return !!post && /\*\*[^*]+\*\*/.test(post.en) && post.en.replace(/\*\*[^*]+\*\*/, '').trim().length > 3
}

/** 같은 Day·같은 품사에서 오답 보기 3개 */
const mainMeaning = (x: Word) => plainMeaning(x.meaning).split(' / ')[0]

function distractors(w: Word, n: number, key: (x: Word) => string): Word[] {
  const ans = key(w)
  const pool = (list: Word[]) => list.filter((x) => x.id !== w.id && key(x) !== ans && x.word !== w.word && mainMeaning(x) !== mainMeaning(w))
  const same = pool(wordsOfDay(w.day))
  const samePos = same.filter((x) => (x.pos[0] ?? '') === (w.pos[0] ?? '') || x.tier === w.tier)
  const picked: Word[] = []
  const seen = new Set<string>([ans])
  for (const x of [...shuffle(samePos), ...shuffle(same), ...shuffle(pool(WORDS)).slice(0, 30)]) {
    const k = key(x)
    if (seen.has(k)) continue
    seen.add(k)
    picked.push(x)
    if (picked.length === n) break
  }
  return picked
}

// 시연 메뉴에서 고른 퀴즈 유형 (테스트용, 이 탭에서만 유지). null이면 원래대로 랜덤
const FORCE_KEY = 'demo-qtype'
let forced: QType | null = (() => {
  try {
    return (sessionStorage.getItem(FORCE_KEY) as QType | null) || null
  } catch {
    return null
  }
})()
export const forcedQType = () => forced
export function setForcedQType(t: QType | null) {
  forced = t
  try {
    if (t) sessionStorage.setItem(FORCE_KEY, t)
    else sessionStorage.removeItem(FORCE_KEY)
  } catch {
    /* 저장 못 해도 이 화면에선 적용됨 */
  }
}

/**
 * 문제 종류 고르기. types = 설정에서 켜 둔 종류(없으면 전부).
 * Day 퀴즈: 켜 둔 종류 중 이 단어로 낼 수 있는 것을 고르게. 복습: 단계에 맞는 종류를 고르되 꺼져 있으면 켜 둔 것 중에서.
 */
export function pickType(opts: {
  mode: 'day' | 'review' | 'practice'
  word: Word
  attempt: number
  card?: Card
  post?: Post
  types?: QType[]
}): QType {
  const { word, attempt, post, mode } = opts
  // 개발/캡처용: localStorage 'dev-qtype'으로 유형 고정
  const dev = import.meta.env.DEV && typeof localStorage !== 'undefined' ? (localStorage.getItem('dev-qtype') as QType | null) : null
  if (forced ?? dev) return (forced ?? dev)!
  const on = ALL_QTYPES.filter((t) => (opts.types?.length ? opts.types : ALL_QTYPES).includes(t))
  // 이 단어로 낼 수 있는 종류 (스펠링·빈칸은 안 되는 단어가 있음)
  const can = on.filter((t) => (t === 'spell' ? canSpell(word) : t === 'blank' ? blankable(post) : true))
  const usable = can.length ? can : on
  if (attempt > 0) return usable[0] // 다시 나온 문제는 켜 둔 것 중 가장 쉬운 종류로
  if (mode === 'day') return usable[Math.floor(Math.random() * usable.length)]
  const t = byStage(opts)
  return usable.includes(t) ? t : usable[Math.floor(Math.random() * usable.length)]
}

/** 복습: 단계가 오를수록 어려운 종류 */
function byStage({ word, card, post }: { word: Word; card?: Card; post?: Post }): QType {
  const r = Math.random()
  const stage = card?.stage ?? 1
  const leech = (card?.lapses ?? 0) >= 3
  if (leech) return canSpell(word) && r < 0.5 ? 'spell' : 'listen'
  if (stage <= 2) return r < 0.7 ? 'meaning' : 'listen'
  if (stage <= 4) return blankable(post) && r < 0.4 ? 'blank' : r < 0.75 ? 'reverse' : 'meaning'
  if (canSpell(word) && r < 0.45) return 'spell'
  return r < 0.7 ? 'reverse' : 'listen'
}

export function makeQuestion(id: string, type: QType, post?: Post): Question {
  const word = WORD.get(id)!
  // 보기에는 대표 뜻(첫 품사)만
  const m = (x: Word) => plainMeaning(x.meaning).split(' / ')[0]
  if (type === 'spell') {
    const accept = spellAnswers(word)
    if (accept) return { id, type, word, options: [], answer: word.word, accept }
    type = 'reverse'
  }
  if (type === 'blank') {
    if (post && blankable(post)) {
      const sentence = post.en.replace(/\*\*[^*]+\*\*/, '_____')
      const opts = shuffle([word, ...distractors(word, 3, (x) => x.word)]).map((x) => x.word)
      return { id, type, word, options: opts, answer: word.word, blankSentence: sentence }
    }
    type = 'reverse'
  }
  if (type === 'reverse') {
    const opts = shuffle([word, ...distractors(word, 3, (x) => x.word)]).map((x) => x.word)
    return { id, type, word, options: opts, answer: word.word }
  }
  // meaning / listen
  const opts = shuffle([word, ...distractors(word, 3, m)]).map(m)
  return { id, type, word, options: opts, answer: m(word) }
}

export function checkSpell(q: Question, input: string) {
  const v = input.trim().toLowerCase().replace(/\s+/g, ' ')
  return (q.accept ?? []).includes(v)
}
