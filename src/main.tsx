import { AuthenticateWithRedirectCallback, ClerkProvider, useAuth } from '@clerk/react'
import { koKR } from '@clerk/localizations'
import { Analytics } from '@vercel/analytics/react'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Splash } from './components/Login'
import { CLERK_KEY } from './lib/account'
import { startSync } from './lib/sync'
import './styles.css'

registerSW({ immediate: true })

// Clerk 기본 창(이메일 로그인·가입)을 한국어로, 앱 이름은 '보카탐라'로
const localization = {
  ...koKR,
  signIn: { ...koKR.signIn, start: { ...koKR.signIn?.start, title: '보카탐라에 로그인', titleCombined: '보카탐라에 로그인' } },
  signUp: { ...koKR.signUp, start: { ...koKR.signUp?.start, title: '보카탐라 계정 만들기', titleCombined: '보카탐라 계정 만들기' } },
}

// 저장 공간이 부족하거나 오래 안 열었을 때 브라우저가 진도(localStorage)를 지우지 않도록 요청
navigator.storage?.persist?.().catch(() => {})

/** 로그인은 선택: 로그인돼 있으면 서버 동기화를 켠다. 앱은 항상 바로 연다. */
function Gate() {
  const { isSignedIn, userId } = useAuth()
  useEffect(() => {
    if (isSignedIn && userId) startSync(userId)
  }, [isSignedIn, userId])

  if (new URLSearchParams(location.search).has('sso-callback'))
    return (
      <>
        <Splash />
        <AuthenticateWithRedirectCallback signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/" />
      </>
    )
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {CLERK_KEY ? (
        <ClerkProvider publishableKey={CLERK_KEY} afterSignOutUrl="/" localization={localization} appearance={{ variables: { colorPrimary: '#1d9bf0' } }}>
          <Gate />
        </ClerkProvider>
      ) : (
        // 키가 없는 로컬 개발: 로그인 없이 이 기기에만 저장
        <App />
      )}
      <Analytics />
    </ErrorBoundary>
  </StrictMode>,
)
