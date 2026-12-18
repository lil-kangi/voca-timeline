import { useEffect, useState, useSyncExternalStore } from 'react'
import { authErrorText, clearAuthError, resetPassword, signInEmail, signInGoogle, signUpEmail, useAccount } from '../lib/account'
import { toast } from '../lib/toast'
import { isDemo, useStore } from '../lib/store'
import { Icon, Logo } from './icons'

// 로그인은 강제하지 않는다. Day마다 최대 세 번 아래 시트로 권하고, '나중에'로 닫을 수 있다.
// ① 그 Day에 처음 ♥나 북마크를 눌렀을 때  ② 1회차 탐라를 끝까지 내렸을 때  ③ 그 Day의 퀴즈까지 끝냈을 때

const ASKED_KEY = 'voca-timeline-login-asked-v2' // 이미 물어본 시점들 (예: "3-act", "3-r1", "3-done")

function readAsked(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(ASKED_KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

let manual = false
let reached = 0 // 1회차 탐라를 끝까지 내린 Day
const subs = new Set<() => void>()
/** 프로필의 '로그인' 버튼 등에서 직접 열기 */
export function openLogin() {
  manual = true
  subs.forEach((f) => f())
}
/** 1회차 탐라 맨 아래에 닿았을 때 호출 */
export function round1Finished(day: number) {
  if (day <= reached) return
  reached = day
  subs.forEach((f) => f())
}
function closeManual() {
  manual = false
  subs.forEach((f) => f())
}

/** 앱 전체에 하나: 조건이 되면 로그인 시트를 띄운다 */
export function LoginPrompt() {
  const { enabled, loaded, signedIn, error } = useAccount()
  const sub = (cb: () => void) => {
    subs.add(cb)
    return () => subs.delete(cb)
  }
  const isManual = useSyncExternalStore(sub, () => manual)
  const reachedDay = useSyncExternalStore(sub, () => reached)
  const doneDay = useStore((s) => Math.max(0, ...Object.entries(s.days).filter(([, r]) => r.phase === 'done').map(([d]) => Number(d))))
  // ♥나 북마크를 하나라도 누른 가장 최근 Day
  const actDay = useStore((s) => Math.max(0, ...Object.entries(s.days).filter(([, r]) => r.liked.length + r.marked.length > 0).map(([d]) => Number(d))))
  const [asked, setAsked] = useState(readAsked)
  const [ready, setReady] = useState(false)

  // 조건이 된 시점들 (나중 일부터). 하나를 보여 주고, 닫으면 이미 지난 시점들도 함께 '물어봄' 처리해서 연달아 뜨지 않게 한다
  const met = [doneDay && `${doneDay}-done`, reachedDay && `${reachedDay}-r1`, actDay && `${actDay}-act`].filter((k): k is string => !!k && !asked.includes(k))
  const pending = met[0]
  // 시연 중엔 시연용 진도로 로그인 안내를 띄우지 않는다
  const due = enabled && loaded && !signedIn && !!pending && !isDemo()
  // ♥·북마크: 누른 게 화면에 반영된 뒤 / 1회차: 맨 아래 '2회차 보기' 버튼이 먼저 보이게 / 퀴즈: 완주 축하 화면을 잠깐 본 뒤에
  useEffect(() => {
    if (!due) {
      setReady(false)
      return
    }
    const wait = pending?.endsWith('-done') ? 1500 : pending?.endsWith('-r1') ? 700 : 400
    const t = setTimeout(() => setReady(true), wait)
    return () => clearTimeout(t)
  }, [due, pending])

  if (!enabled || signedIn) return null
  if (!isManual && !error && !(due && ready)) return null
  const later = () => {
    clearAuthError()
    if (isManual) closeManual()
    if (met.length) {
      const next = [...asked, ...met].slice(-90)
      localStorage.setItem(ASKED_KEY, JSON.stringify(next))
      setAsked(next)
    }
  }
  return <LoginSheet onLater={later} />
}

function LoginSheet({ onLater }: { onLater: () => void }) {
  const { loaded, error } = useAccount()
  const [mode, setMode] = useState<'start' | 'signin' | 'signup'>('start')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(error)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')

  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await f()
    } catch (e) {
      setErr(authErrorText((e as { code?: string })?.code) || '로그인하지 못했어요. 잠시 뒤 다시 해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  // 새 계정이면 구글 로그인이 알아서 가입까지 해 준다
  const google = () => run(signInGoogle)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    void run(() => (mode === 'signup' ? signUpEmail(email, pw) : signInEmail(email, pw)))
  }
  const forgot = () => {
    if (!email.trim()) return setErr('이메일을 먼저 입력해 주세요.')
    void run(async () => {
      await resetPassword(email)
      toast('비밀번호 재설정 메일을 보냈어요.')
    })
  }

  return (
    <div className="sheet-bg" onClick={onLater}>
      <div className="sheet login-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="login-logo">
          {mode !== 'start' && (
            // X 로그인 창처럼 왼쪽 위 화살표로 처음(구글/이메일 선택)으로 돌아간다
            <button
              type="button"
              className="iconbtn login-back"
              onClick={() => {
                setErr('')
                setMode('start')
              }}
              aria-label="뒤로"
            >
              <Icon name="back" size={20} />
            </button>
          )}
          <Logo size={30} />
        </div>
        {mode === 'start' ? (
          <>
            <h2>진도가 날아가지 않게 로그인하세요</h2>
            <div className="login-actions">
              <button className="btn lg block login-google" onClick={google} disabled={busy || !loaded}>
                <GoogleG />
                Google 계정으로 계속하기
              </button>
              <button className="btn lg block line" onClick={() => setMode('signin')} disabled={!loaded}>
                이메일로 계속하기
              </button>
              {err && <p className="login-err">{err}</p>}
              <button className="login-later" onClick={onLater}>
                나중에
              </button>
            </div>
          </>
        ) : (
          <form className="login-actions" onSubmit={submit}>
            <h2 style={{ marginBottom: 12 }}>{mode === 'signup' ? '계정 만들기' : '이메일로 로그인'}</h2>
            <input className="login-input" type="email" inputMode="email" autoComplete="email" placeholder="이메일" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input
              className="login-input"
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder={mode === 'signup' ? '비밀번호 (6자 이상)' : '비밀번호'}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
            {err && <p className="login-err">{err}</p>}
            <button className="btn lg block" type="submit" disabled={busy || !email || !pw}>
              {mode === 'signup' ? '가입하기' : '로그인'}
            </button>
            {mode === 'signin' && (
              <button type="button" className="btn lg block line" onClick={forgot} disabled={busy}>
                비밀번호를 잊으셨나요?
              </button>
            )}
            <p className="login-switch">
              {mode === 'signup' ? '이미 계정이 있나요? ' : '계정이 없나요? '}
              <button
                type="button"
                onClick={() => {
                  setErr('')
                  setMode(mode === 'signup' ? 'signin' : 'signup')
                }}
              >
                {mode === 'signup' ? '로그인' : '가입하기'}
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
