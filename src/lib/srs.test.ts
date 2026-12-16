import { describe, expect, it } from 'vitest'
import { grade, newCard, isLeech, GRADUATED, RECALL_DAYS } from './srs'
import { addDays, weekKey, diffDays } from './date'

const T = '2026-12-16'

describe('newCard', () => {
  it('아는 단어 + 첫 시도 정답 → 14일 뒤', () => {
    const c = newCard(T, { known: true, firstTry: true })
    expect(c.stage).toBe(4)
    expect(c.due).toBe('2026-12-30')
  })
  it('첫 시도 정답 → 3일 뒤', () => {
    expect(newCard(T, { known: false, firstTry: true }).due).toBe('2026-12-19')
  })
  it('오답이 있었으면 → 내일', () => {
    expect(newCard(T, { known: true, firstTry: false }).due).toBe('2026-12-17')
  })
})

describe('grade', () => {
  it('정답이면 1→3→7→14→30→60일 → 졸업', () => {
    let c = newCard(T, { known: false, firstTry: false })
    let day = c.due
    const gaps: number[] = []
    while (c.stage < GRADUATED) {
      c = grade(c, true, day)
      gaps.push(diffDays(c.due, day))
      day = c.due
    }
    expect(gaps).toEqual([3, 7, 14, 30, 60, RECALL_DAYS])
  })
  it('오답이면 1일 단계로 리셋 + lapse 증가, 3번이면 약점', () => {
    let c = newCard(T, { known: false, firstTry: true })
    c = grade(c, false, '2026-12-19')
    expect(c.stage).toBe(1)
    expect(c.due).toBe('2026-12-20')
    c = grade(grade(c, false, c.due), false, '2026-12-22')
    expect(c.lapses).toBe(3)
    expect(isLeech(c)).toBe(true)
  })
  it('졸업 단어 회상 정답 → 졸업 유지, 90일 뒤', () => {
    const c = grade({ stage: GRADUATED, due: T, lapses: 0, reps: 5, learnedOn: T }, true, T)
    expect(c.stage).toBe(GRADUATED)
    expect(c.due).toBe(addDays(T, RECALL_DAYS))
  })
})

describe('date', () => {
  it('월/연 경계', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(diffDays('2027-01-02', '2026-12-30')).toBe(3)
  })
  it('weekKey', () => {
    expect(weekKey('2026-12-16')).toBe('2026-W51')
    expect(weekKey('2027-01-01')).toBe('2026-W53')
  })
})
