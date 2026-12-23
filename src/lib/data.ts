import raw from '../data/words.json'

export type Word = {
  id: string
  day: number
  tier: 'core' | 'extra'
  no: number
  word: string
  pos: string[]
  meaning: string
}
export type DayInfo = { day: number; title: string; count: number }
export type Post = { en: string; ko: string; tw: string; cf?: string; tip?: string; p?: string }

export const DAYS = (raw.days as DayInfo[]).map((d) => ({ day: d.day, title: d.title, count: d.count }))
export const WORDS = raw.words as Word[]
export const TOTAL = WORDS.length
export const WORD = new Map(WORDS.map((w) => [w.id, w]))
const BY_DAY = new Map<number, Word[]>()
for (const w of WORDS) {
  if (!BY_DAY.has(w.day)) BY_DAY.set(w.day, [])
  BY_DAY.get(w.day)!.push(w)
}
export const wordsOfDay = (day: number) => BY_DAY.get(day) ?? []
export const dayInfo = (day: number) => DAYS.find((d) => d.day === day)!
export const LAST_DAY = DAYS[DAYS.length - 1].day

/** "v. 심다 n. 식물"·"v. 들다 / n. 손잡이" → 품사 빼고 "심다 / 식물"·"들다 / 손잡이" */
export function plainMeaning(m: string): string {
  return m
    .replace(/(^|\s)(?:v|n|a|ad|adv|phr|prep|conj)\.\s*/g, (_, sp: string) => (sp ? ' / ' : ''))
    .replace(/(\s*\/\s*)+/g, ' / ')
    .replace(/^ \/ | \/ $/g, '')
    .trim()
}

export function posLabel(w: Word): string {
  const map: Record<string, string> = { v: '동사', n: '명사', a: '형용사', ad: '부사', adv: '부사', phr: '구', prep: '전치사', conj: '접속사' }
  if (w.pos.length) return map[w.pos[0]] ?? w.pos[0]
  return w.word.includes(' ') ? '표현' : '만점어휘'
}

// ── 트윗 문장(예문) : Day별로 지연 로딩 ──
const loaders = import.meta.glob<Record<string, Post>>('../data/posts/day*.json', { import: 'default' })
const cache = new Map<number, Record<string, Post>>()
const pending = new Map<number, Promise<Record<string, Post>>>()

export function postsCached(day: number) {
  return cache.get(day)
}

export function loadPosts(day: number): Promise<Record<string, Post>> {
  if (cache.has(day)) return Promise.resolve(cache.get(day)!)
  if (pending.has(day)) return pending.get(day)!
  const key = `../data/posts/day${String(day).padStart(2, '0')}.json`
  const loader = loaders[key]
  const p = (loader ? loader() : Promise.resolve({}))
    .then((m) => {
      cache.set(day, m)
      return m
    })
    .catch(() => {
      pending.delete(day) // 다음에 다시 시도
      return {} as Record<string, Post>
    })
  pending.set(day, p)
  return p
}

export function fallbackPost(w: Word): Post {
  return { en: `**${w.word}**`, ko: `**${plainMeaning(w.meaning)}**`, tw: `오늘의 단어 **${w.word}** 외우고 감 ✍️` }
}
