import { beforeEach, describe, expect, it } from 'vitest'
import { addDays } from './date'
import { wordsOfDay } from './data'
import { advancePhase, getState, repairStreak, resetAll, setSettings, startDay, today, toggleMark } from './store'

beforeEach(() => resetAll())

describe('연속 기록: 회차 하나만 끝내도 인정', () => {
  it('1회차만 끝내도 오늘 인정, 다음 날 1회차를 또 끝내면 2일', () => {
    startDay(1)
    toggleMark(1, wordsOfDay(1)[0].id) // 3회차가 생기게
    expect(getState().streak.count).toBe(0)
    advancePhase(1) // 1회차 끝
    expect(getState().streak).toMatchObject({ count: 1, last: today() })
    advancePhase(1) // 같은 날 2회차 끝: 그대로 1일
    expect(getState().streak.count).toBe(1)
    setSettings({ dateOffset: 1 })
    advancePhase(1) // 다음 날 3회차 끝
    expect(getState().streak.count).toBe(2)
  })
})

describe('예전 기준으로 끊긴 기록 되살리기', () => {
  const log = (rev: number, nw: number) => ({ rev, ok: rev, nw })
  it('Day를 안 끝내고 복습만 한 날도 이어 붙인다 (12/17~12/20 → 4일)', () => {
    const s = {
      streak: { count: 1, last: '2026-12-20', best: 2 },
      log: { '2026-12-17': log(0, 305), '2026-12-18': log(4, 204), '2026-12-19': log(1, 0), '2026-12-20': log(301, 102) },
      days: {},
    }
    expect(repairStreak(s)).toEqual({ count: 4, last: '2026-12-20', best: 4 })
  })
  it('학습 기록이 없는 날이 끼면 이어 붙이지 않는다', () => {
    const s = {
      streak: { count: 1, last: '2026-12-20', best: 1 },
      log: { '2026-12-18': log(0, 101), '2026-12-20': log(0, 101) },
      days: {},
    }
    expect(repairStreak(s)).toEqual({ count: 1, last: '2026-12-20', best: 1 })
  })
  it('기록을 줄이지 않고, 기준일 뒤의 복습 기록은 쓰지 않는다', () => {
    const after = addDays('2026-12-20', 2)
    const s = {
      streak: { count: 5, last: '2026-12-15', best: 7 },
      log: { [after]: log(3, 0), [addDays(after, 1)]: log(3, 0) },
      days: {},
    }
    expect(repairStreak(s)).toEqual(s.streak)
  })
})
