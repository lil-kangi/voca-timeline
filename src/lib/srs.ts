import { addDays } from './date'

/**
 * 망각 곡선 복습 단계.
 * stage n = 다음 복습까지 INTERVALS[n]일. stage 7 = 졸업(가끔 회상 퀴즈).
 * 당일 학습(타임라인 3회차 + 멘션 퀴즈)을 마친 단어가 stage 1~4로 들어온다.
 */
export const INTERVALS = [0, 1, 3, 7, 14, 30, 60] as const
export const GRADUATED = 7
export const RECALL_DAYS = 90
export const LEECH_LAPSES = 3

export type Card = {
  stage: number
  due: string
  lapses: number
  reps: number
  learnedOn: string
  known?: boolean
  last?: string
}

export function intervalFor(stage: number): number {
  return stage >= GRADUATED ? RECALL_DAYS : INTERVALS[stage]
}

/** 당일 학습 결과로 첫 단계를 정한다. */
export function initialStage(opts: { known: boolean; firstTry: boolean }): number {
  if (opts.known && opts.firstTry) return 4 // 이미 아는 단어 → 14일 뒤
  if (opts.firstTry) return 2 // 한 번에 맞힘 → 3일 뒤
  return 1 // 헷갈림 → 내일
}

export function newCard(today: string, opts: { known: boolean; firstTry: boolean }): Card {
  const stage = initialStage(opts)
  return { stage, due: addDays(today, intervalFor(stage)), lapses: 0, reps: 1, learnedOn: today, known: opts.known, last: today }
}

export function grade(card: Card, correct: boolean, today: string): Card {
  if (correct) {
    const stage = Math.min(card.stage + 1, GRADUATED)
    return { ...card, stage, due: addDays(today, intervalFor(stage)), reps: card.reps + 1, last: today }
  }
  return { ...card, stage: 1, due: addDays(today, 1), lapses: card.lapses + 1, reps: card.reps + 1, last: today }
}

export const isLeech = (c: Card | undefined) => !!c && c.lapses >= LEECH_LAPSES
export const isDue = (c: Card, today: string) => c.due <= today
export const isMastered = (c: Card) => c.stage >= 4

export function stageLabel(stage: number): string {
  if (stage >= GRADUATED) return '졸업'
  return `${INTERVALS[stage]}일 주기`
}
