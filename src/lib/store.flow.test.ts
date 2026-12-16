import { beforeEach, describe, expect, it } from 'vitest'
import { wordsOfDay } from './data'
import {
  advancePhase, answerDayQuiz, answerReview, bossAvailable, currentDay, doneToday, dueIds, ensureReview,
  feedOrder, finishBoss, getState, resetAll, setSettings, startDay, toggleLike, toggleMark, weekWrong,
} from './store'

const day1 = wordsOfDay(1).map((w) => w.id)

beforeEach(() => resetAll())

function playQuiz(day: number, wrongSet: Set<string>) {
  let guard = 0
  while (getState().days[day].phase === 'quiz' && guard++ < 1000) {
    const q = getState().days[day].quiz!
    const id = q.queue[0]
    const first = !(id in q.graded)
    answerDayQuiz(day, id, !(first && wrongSet.has(id)))
  }
}

describe('하루 흐름', () => {
  it('p1 → p2 → p3 → quiz → done, 카드 생성과 단계', () => {
    startDay(1)
    expect(currentDay(getState())).toBe(1)
    toggleLike(1, day1[0]) // 아는 단어
    toggleLike(1, day1[1])
    toggleMark(1, day1[2]) // 헷갈림
    advancePhase(1)
    expect(getState().days[1].phase).toBe('p2')
    advancePhase(1)
    const p3 = feedOrder(1, 'p3', getState().days[1])
    expect(getState().days[1].phase).toBe('p3')
    expect(p3).toEqual([day1[2]]) // 3회차 = 북마크한 단어만
    advancePhase(1)
    expect(getState().days[1].phase).toBe('quiz')
    playQuiz(1, new Set([day1[1], day1[5]]))
    const s = getState()
    expect(s.days[1].phase).toBe('done')
    expect(Object.keys(s.cards).length).toBe(day1.length)
    expect(s.cards[day1[0]].stage).toBe(4) // 아는 단어 + 첫 시도 정답
    expect(s.cards[day1[1]].stage).toBe(1) // 아는 단어였지만 틀림
    expect(s.cards[day1[3]].stage).toBe(2) // 첫 시도 정답
    expect(s.streak.count).toBe(1)
    expect(doneToday(s)).toEqual([1])
    expect(currentDay(s)).toBe(2)
  })

  it('같은 답이 두 번 눌려도 한 번만 처리 (마지막 한 문제 오답 연타 포함)', () => {
    startDay(1); advancePhase(1); advancePhase(1)
    if (getState().days[1].phase !== 'quiz') advancePhase(1)
    const id = getState().days[1].quiz!.queue[0]
    answerDayQuiz(1, id, true, 0)
    answerDayQuiz(1, id, true, 0)
    expect(Object.keys(getState().days[1].quiz!.graded).length).toBe(1)
    // 큐가 [id] 하나뿐일 때 오답 두 번 연타
    let guard = 0
    while (getState().days[1].quiz!.queue.length > 1 && guard++ < 500) answerDayQuiz(1, getState().days[1].quiz!.queue[0], true)
    const last = getState().days[1].quiz!.queue[0]
    answerDayQuiz(1, last, false, 0)
    answerDayQuiz(1, last, false, 0)
    expect(getState().days[1].quiz!.attempts[last]).toBe(1)
  })

  it('다음 날 복습: 틀린 단어만 1일 뒤, 오답은 리셋 + 끝에 다시', () => {
    startDay(1); advancePhase(1); advancePhase(1); if (getState().days[1].phase !== 'quiz') advancePhase(1)
    playQuiz(1, new Set([day1[4], day1[6]]))
    setSettings({ dateOffset: 1 })
    expect(dueIds(getState()).sort()).toEqual([day1[4], day1[6]].sort())
    ensureReview()
    const r = getState().review!
    expect(r.total).toBe(2)
    const first = r.queue[0]
    answerReview(first, false)
    expect(getState().review!.queue.at(-1)).toBe(first)
    expect(getState().cards[first].lapses).toBe(1)
    let guard = 0
    while (getState().review!.queue.length && guard++ < 10) answerReview(getState().review!.queue[0], true)
    expect(getState().review!.queue.length).toBe(0)
    expect(getState().cards[first].stage).toBe(1) // 처음에 틀렸으니 리셋 유지
    // 3일 뒤: 첫 시도 정답 단어들이 복습에 나와야 함
    setSettings({ dateOffset: 3 })
    expect(dueIds(getState()).length).toBeGreaterThan(90)
  })

  it('보스전: 이번 주 틀린 단어 5개 이상이면 열리고, 끝내면 이번 주는 닫힘 + 틀린 단어 내일로', () => {
    startDay(1); advancePhase(1); advancePhase(1); if (getState().days[1].phase !== 'quiz') advancePhase(1)
    playQuiz(1, new Set(day1.slice(0, 6)))
    const s = getState()
    expect(weekWrong(s).length).toBe(6)
    expect(bossAvailable(s)).toBe(true)
    finishBoss(5, [day1[10]])
    expect(bossAvailable(getState())).toBe(false)
    expect(getState().cards[day1[10]].stage).toBe(1)
  })

  it('30 Day를 다 끝내면 currentDay = null', () => {
    for (let d = 1; d <= 30; d++) {
      startDay(d); advancePhase(d); advancePhase(d); if (getState().days[d].phase !== 'quiz') advancePhase(d)
      playQuiz(d, new Set())
    }
    expect(currentDay(getState())).toBeNull()
  }, 60000)
})
