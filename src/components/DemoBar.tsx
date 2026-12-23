import { useState } from 'react'
import { LAST_DAY } from '../lib/data'
import { demoState, useIsAdmin, type DemoStage } from '../lib/demo'
import { currentDay, exitDemo, isDemo, setDemoState, useStore } from '../lib/store'
import { flushBeforeDemo } from '../lib/sync'
import { toast } from '../lib/toast'
import { Icon } from './icons'

// 테스트 주소·개발 서버 전용: 화면 위에 떠 있는 '시연' 버튼. 누르면 Day·회차·퀴즈·복습·보스전 화면으로 바로 간다.

/** 시연 모드에서 이동할 화면 */
export type DemoDest = 'home' | 'noti' | 'weak' | 'boss' | 'me'

const BUTTONS: { label: string; stage: DemoStage; dest: DemoDest }[] = [
  { label: '1회차', stage: 'p1', dest: 'home' },
  { label: '2회차', stage: 'p2', dest: 'home' },
  { label: '3회차', stage: 'p3', dest: 'home' },
  { label: '퀴즈', stage: 'quiz', dest: 'home' },
  { label: 'Day 완료', stage: 'done', dest: 'home' },
  { label: '복습 멘션', stage: 'p1', dest: 'noti' },
  { label: '약점 단어', stage: 'p1', dest: 'weak' },
  { label: '보스전', stage: 'p1', dest: 'boss' },
  { label: '프로필', stage: 'p1', dest: 'me' },
  { label: '30 Day 완주', stage: 'all', dest: 'home' },
]

let lastDay = 3

async function enter(day: number, stage: DemoStage) {
  if (!isDemo()) await flushBeforeDemo()
  setDemoState(demoState(day, stage))
}

export function DemoBar({ onGo }: { onGo: (d: DemoDest) => void }) {
  const admin = useIsAdmin()
  const on = useStore(() => isDemo())
  const cur = useStore((s) => Math.min(currentDay(s) ?? LAST_DAY, LAST_DAY))
  const [open, setOpen] = useState(false)
  const [day, setDayRaw] = useState(lastDay)
  const setDay = (d: number) => setDayRaw((lastDay = Math.min(LAST_DAY, Math.max(1, d))))

  // 운영 사이트에선 버튼이 없지만, 예전에 켜 둔 시연 모드가 남아 있으면 끝낼 수 있게 보여 준다
  if (!admin && !on) return null

  const go = async (stage: DemoStage, dest: DemoDest) => {
    // 복습·보스전은 지난 Day 기록이 있어야 보여서 최소 Day 3으로
    await enter(dest === 'home' ? day : Math.max(day, 3), stage)
    setOpen(false)
    onGo(dest)
  }
  const label = on ? `시연 · Day ${cur}` : '시연'

  return (
    <>
      <button className="demo-fab" onClick={() => setOpen(true)} aria-label="시연 메뉴">
        <Icon name="play" size={16} />
        {label}
      </button>
      {open && (
        <div className="sheet-bg" onClick={() => setOpen(false)}>
          <div className="sheet demo-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grab" />
            <div className="demo-day">
              <button onClick={() => setDay(day - 1)} aria-label="이전 Day">
                −
              </button>
              <b>Day {day}</b>
              <button onClick={() => setDay(day + 1)} aria-label="다음 Day">
                +
              </button>
            </div>
            <div className="demo-grid">
              {BUTTONS.map((b) => (
                <button key={b.label} className="btn line" onClick={() => go(b.stage, b.dest)}>
                  {b.label}
                </button>
              ))}
            </div>
            {on && (
              <button
                className="btn block line demo-exit"
                onClick={() => {
                  exitDemo()
                  setOpen(false)
                  toast('원래 진도로 돌아왔어요')
                  onGo('home')
                }}
              >
                시연 끝내기 (원래 진도로)
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
