import { describe, expect, it, vi } from 'vitest'

// 시연 모드는 localStorage에 진짜 진도와 시연 진도를 나눠 저장하므로, 테스트용 저장소를 먼저 깐다
vi.hoisted(() => {
  const m = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size
    },
  }
})

const { demoState } = await import('./demo')
const store = await import('./store')
const { advancePhase, bossAvailable, currentDay, doneToday, dueIds, enterDemo, exitDemo, getState, isDemo, leeches, setDemoState, startDay } = store

describe('시연 모드', () => {
  it('진짜 진도는 그대로 두고, 끄면 돌아온다', () => {
    startDay(1)
    advancePhase(1)
    const realJson = JSON.stringify(getState())
    enterDemo(demoState(5, 'quiz'))
    expect(isDemo()).toBe(true)
    expect(localStorage.getItem('voca-timeline-v1')).toBe(realJson)
    expect(currentDay(getState())).toBe(5)
    expect(getState().days[5].phase).toBe('quiz')
    expect(getState().days[5].quiz!.queue.length).toBeGreaterThan(0)
    // 시연 중 진도가 바뀌어도 진짜 진도는 안 바뀜
    advancePhase(5)
    setDemoState(demoState(2, 'p3'))
    expect(localStorage.getItem('voca-timeline-v1')).toBe(realJson)
    exitDemo()
    expect(isDemo()).toBe(false)
    expect(localStorage.getItem('voca-timeline-demo')).toBeNull()
    expect(JSON.stringify(getState())).toBe(realJson)
    expect(getState().days[1].phase).toBe('p2')
  })

  it('회차별 상태가 홈 화면 조건에 맞는다', () => {
    for (const stage of ['p1', 'p2', 'p3', 'quiz'] as const) {
      const s = demoState(4, stage)
      expect(currentDay(s)).toBe(4)
      expect(s.days[4].phase).toBe(stage)
      expect(doneToday(s)).toEqual([]) // 어제까지 끝낸 상태라 '오늘 완료' 화면이 안 뜬다
      if (stage === 'p3') expect(s.days[4].marked.length).toBe(8)
    }
    const done = demoState(4, 'done')
    expect(doneToday(done)).toEqual([4])
    expect(currentDay(done)).toBe(5)
    expect(currentDay(demoState(1, 'all'))).toBeNull()
  })

  it('복습 12개(약점 4개)와 보스전이 열려 있다', () => {
    const s = demoState(3, 'p1')
    expect(dueIds(s).length).toBe(12)
    expect(leeches(s).length).toBe(4)
    expect(bossAvailable(s)).toBe(true)
  })
})
