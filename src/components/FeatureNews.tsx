import { useState, type ReactNode } from 'react'
import { setSettings, useStore } from '../lib/store'

// 새 기능 안내: 퀴즈 제한 시간. 퀴즈(Day 퀴즈·복습)를 처음 열 때 문제 대신 아래 시트를 한 번 띄우고,
// 거기서 바로 제한 시간을 켜거나 그냥 시작한다. 한 번 고르면 다시 안 나온다(설정 > 퀴즈에서 바꿈).

const KEY = 'voca-ask-quiztime'
const asked = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return true
  }
}

/** 시연 메뉴용: 안내를 처음처럼 다시 보이게 */
export function resetFeatureNews() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 무시 */
  }
}

const SECS = [3, 5, 7] as const

/** 퀴즈 앞에 두는 문: 아직 안 물어봤고 제한 시간이 꺼져 있으면 시트를 먼저, 고르면 퀴즈(children) */
export function QuizTimeGate({ children }: { children: ReactNode }) {
  const quizTime = useStore((s) => s.settings.quizTime)
  const [done, setDone] = useState(asked)
  const [sec, setSec] = useState<(typeof SECS)[number]>(5)
  if (done || quizTime > 0) return <>{children}</>
  const finish = (on: boolean) => {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* 저장 못 해도 이번엔 닫힘 */
    }
    if (on) setSettings({ quizTime: sec })
    setDone(true)
  }
  return (
    <div className="sheet-bg">
      <div className="sheet login-sheet news-sheet">
        <div className="grab" />
        <div className="news-tag">새 기능</div>
        <h2>제한 시간 안에 떠올려 볼래요?</h2>
        <p className="reset-desc">보자마자 뜻이 떠올라야 진짜 외운 거예요. 시간 안에 떠올려야 보기가 열리고, 넘기면 오답이에요. 설정 &gt; 퀴즈에서 언제든 바꿀 수 있어요.</p>
        <div className="seg news-seg" role="radiogroup" aria-label="제한 시간">
          {SECS.map((s) => (
            <button key={s} role="radio" aria-checked={sec === s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>
              {s}초
            </button>
          ))}
        </div>
        <div className="login-actions">
          <button className="btn lg block blue" onClick={() => finish(true)}>
            도전하기
          </button>
          <button className="btn lg block line" onClick={() => finish(false)}>
            그냥 풀래요
          </button>
        </div>
      </div>
    </div>
  )
}
