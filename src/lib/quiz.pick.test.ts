import { describe, expect, it } from 'vitest'
import { WORDS } from './data'
import { ALL_QTYPES, canSpell, pickType, type QType } from './quiz'

// 설정의 '문제 종류'를 지키는지 (하트와 상관없이 켜 둔 종류만)
const w = WORDS.find((x) => canSpell(x))!
const post = { en: `We need to **${w.word}** this today.`, ko: '', tw: '' }
const many = (o: Parameters<typeof pickType>[0]) => new Set(Array.from({ length: 300 }, () => pickType(o)))

describe('퀴즈 종류 설정', () => {
  it('Day 퀴즈: 켜 둔 종류만, 전부 켜면 다섯 종류 다 나옴', () => {
    expect(many({ mode: 'day', word: w, attempt: 0, post, types: ['listen', 'spell'] })).toEqual(new Set(['listen', 'spell']))
    expect(many({ mode: 'day', word: w, attempt: 0, post, types: [...ALL_QTYPES] }).size).toBe(5)
  })
  it('복습: 단계별 종류가 꺼져 있으면 켜 둔 것 중에서', () => {
    for (const stage of [1, 3, 5]) {
      const got = many({ mode: 'review', word: w, attempt: 0, post, card: { stage, due: '', lapses: 0, reps: 1 } as never, types: ['blank'] })
      expect(got).toEqual(new Set<QType>(['blank']))
    }
  })
  it('다시 나온 문제: 켜 둔 것 중 가장 쉬운 종류', () => {
    expect(pickType({ mode: 'day', word: w, attempt: 1, post, types: ['spell', 'reverse'] })).toBe('reverse')
    expect(pickType({ mode: 'day', word: w, attempt: 1, post, types: [...ALL_QTYPES] })).toBe('meaning')
  })
  it('예문이 없어 빈칸을 못 내면 켜 둔 다른 종류로', () => {
    expect(many({ mode: 'day', word: w, attempt: 0, types: ['blank', 'listen'] })).toEqual(new Set(['listen']))
  })
})
