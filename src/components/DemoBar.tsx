import { useEffect, useState } from 'react'
import { LAST_DAY } from '../lib/data'
import { demoState, useIsAdmin, useIsAdminAccount, type DemoStage } from '../lib/demo'
import { currentDay, exitDemo, isDemo, setDemoState, useStore } from '../lib/store'
import { flushBeforeDemo, useSync } from '../lib/sync'
import { toast } from '../lib/toast'
import { Icon } from './icons'

// 시연 계정 전용: 화면 위에 떠 있는 '시연' 버튼. 누르면 Day·회차·퀴즈·복습·보스전 화면으로 바로 간다.
// 시연 계정으로 앱을 열면 처음부터 시연 모드로 시작한다 (진짜 진도는 따로 보관, 서버에 올리지 않음).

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

const AUTO_KEY = 'voca-demo-auto' // 이번 실행에서 자동 시연을 이미 켰는지 (끄면 다시 켜지지 않게)
let lastDay = 3

async function enter(day: number, stage: DemoStage) {
  if (!isDemo()) await flushBeforeDemo()
  setDemoState(demoState(day, stage))
}

export function DemoBar({ onGo }: { onGo: (d: DemoDest) => void }) {
  const admin = useIsAdmin()
  const account = useIsAdminAccount()
  const on = useStore(() => isDemo())
  const cur = useStore((s) => Math.min(currentDay(s) ?? LAST_DAY, LAST_DAY))
  const sync = useSync()
  const [open, setOpen] = useState(false)
  const [day, setDayRaw] = useState(lastDay)
  const setDay = (d: number) => setDayRaw((lastDay = Math.min(LAST_DAY, Math.max(1, d))))

  // 시연 계정이면 처음부터 시연 모드 (계정 진도를 한 번 맞춘 뒤, 늦어도 4초 뒤)
  useEffect(() => {
    if (!account || isDemo() || sessionStorage.getItem(AUTO_KEY)) return
    const start = () => {
      if (isDemo() || sessionStorage.getItem(AUTO_KEY)) return
      sessionStorage.setItem(AUTO_KEY, '1')
      void enter(lastDay, 'p1').then(() => toast('시연 모드로 시작해요'))
    }
    if (sync.syncedAt || sync.error) return start()
    const t = setTimeout(start, 4000)
    return () => clearTimeout(t)
  }, [account, sync.syncedAt, sync.error])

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
                  sessionStorage.setItem(AUTO_KEY, '1')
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
