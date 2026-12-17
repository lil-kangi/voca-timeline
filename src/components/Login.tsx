import { useClerk } from '@clerk/react'
import { useState } from 'react'
import { Logo } from './icons'

/** X 모바일 앱의 첫 화면(로그인 전)과 같은 구성 */
export function Login() {
  const clerk = useClerk()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const google = async () => {
    const signIn = clerk.client?.signIn
    if (!signIn) return
    setBusy(true)
    setErr('')
    try {
      // 새 계정이면 Clerk가 알아서 가입으로 넘겨 준다
      await signIn.authenticateWithRedirect({ strategy: 'oauth_google', redirectUrl: '/?sso-callback', redirectUrlComplete: '/' })
    } catch {
      setBusy(false)
      setErr('Google 로그인을 시작하지 못했어요. 잠시 뒤 다시 해 주세요.')
    }
  }

  return (
    <div className="login">
      <div className="login-logo">
        <Logo size={34} />
      </div>
      <div className="login-body">
        <h1>지금 탐라에 올라오는 토익 단어를 확인하세요.</h1>
        <div className="login-actions">
          <button className="btn lg block login-google" onClick={google} disabled={busy || !clerk.loaded}>
            <GoogleG />
            Google 계정으로 계속하기
          </button>
          <div className="login-or">
            <span>또는</span>
          </div>
          <button className="btn lg block" onClick={() => clerk.openSignUp({})} disabled={!clerk.loaded}>
            계정 만들기
          </button>
          <p className="login-legal">로그인하면 진도가 계정에 저장돼서, 폰을 바꾸거나 다른 브라우저로 열어도 이어서 할 수 있어요.</p>
          {err && <p className="login-legal" style={{ color: 'var(--like)' }}>{err}</p>}
        </div>
      </div>
      <p className="login-foot">
        이미 계정이 있나요?{' '}
        <button onClick={() => clerk.openSignIn({})} disabled={!clerk.loaded}>
          로그인
        </button>
      </p>
    </div>
  )
}

/** 로그인 확인 중 화면 (X처럼 로고만) */
export function Splash() {
  return (
    <div className="login" style={{ justifyContent: 'center', alignItems: 'center' }}>
      <Logo size={60} />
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
