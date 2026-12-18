import { Analytics } from '@vercel/analytics/react'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useAccount } from './lib/account'
import { startSync } from './lib/sync'
import './styles.css'

// 새 버전 확인: 앱은 저장해 둔 화면을 먼저 띄우기 때문에, 켜 둔 채로 쓰면 새 배포를 모를 수 있다.
// 앱으로 돌아올 때(다른 창·앱에서 복귀)와 30분마다 서버에 새 버전이 있는지 묻고, 있으면 받아서 바로 새로고침한다(autoUpdate).
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    let last = 0
    const check = () => {
      if (!navigator.onLine || Date.now() - last < 60_000) return
      last = Date.now()
      reg.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    window.addEventListener('focus', check)
    setInterval(check, 30 * 60_000)
  },
})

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
