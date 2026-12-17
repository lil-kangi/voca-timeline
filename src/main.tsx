import { Analytics } from '@vercel/analytics/react'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useAccount } from './lib/account'
import { startSync } from './lib/sync'
import './styles.css'

registerSW({ immediate: true })

// 저장 공간이 부족하거나 오래 안 열었을 때 브라우저가 진도(localStorage)를 지우지 않도록 요청
navigator.storage?.persist?.().catch(() => {})

/** 로그인은 선택: 로그인돼 있으면 서버 동기화를 켠다. 앱은 항상 바로 연다. */
function Gate() {
  const { signedIn, userId } = useAccount()
  useEffect(() => {
    if (signedIn && userId) startSync(userId)
  }, [signedIn, userId])
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Gate />
      <Analytics />
    </ErrorBoundary>
  </StrictMode>,
)
