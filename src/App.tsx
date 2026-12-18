import { useEffect, useState } from 'react'
import { Bookmarks } from './components/Bookmarks'
import { Boss } from './components/Boss'
import { DayView } from './components/DayView'
import { Home } from './components/Home'
import { LoginPrompt } from './components/Login'
import { Icon } from './components/icons'
import { Notifications } from './components/Notifications'
import { Profile } from './components/Profile'
import { Search } from './components/Search'
import { Settings } from './components/Settings'
import { DemoBar, type DemoDest } from './components/DemoBar'
import { Toast } from './components/ui'
import { WORD, plainMeaning } from './lib/data'
import { reviewRemaining, useStore } from './lib/store'
import { toast, useToast } from './lib/toast'
import { speakWord } from './lib/tts'
import { openWord, useWordSheet } from './lib/wordSheet'

type Tab = 'home' | 'search' | 'noti' | 'bm' | 'me'
type Overlay = { kind: 'day'; day: number } | { kind: 'settings' } | { kind: 'boss' } | null

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [overlay, setOverlayRaw] = useState<Overlay>(null)
  const [notiTab, setNotiTab] = useState<{ tab: 'mention' | 'weak'; n: number }>({ tab: 'mention', n: 0 })
  const theme = useStore((s) => s.settings.theme)
  const reviews = useStore(reviewRemaining)
  const msg = useToast()

  // 테마
  useEffect(() => {
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#ffffff')
    }
    apply()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])

  // 뒤로가기 버튼으로 오버레이 닫기
  const setOverlay = (o: Overlay) => {
    if (o) history.pushState({ o: true }, '')
    setOverlayRaw(o)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const onPop = () => {
      setOverlayRaw(null)
      openWord(null)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const back = () => history.back()

  const go = (t: Tab) => {
    if (overlay) {
      setOverlayRaw(null)
      history.back()
    }
    if (t === tab) window.scrollTo({ top: 0, behavior: 'smooth' })
    else window.scrollTo(0, 0)
    setTab(t)
  }
  const toProfile = () => go('me')
  // 시연 모드: 시연 버튼에서 고른 화면으로 바로 이동
  const demoGo = (d: DemoDest) => {
    if (d === 'boss') {
      setOverlayRaw({ kind: 'boss' })
      window.scrollTo(0, 0)
      return
    }
    if (d === 'noti' || d === 'weak') setNotiTab((x) => ({ tab: d === 'weak' ? 'weak' : 'mention', n: x.n + 1 }))
    go(d === 'weak' ? 'noti' : d)
  }

  let page
  if (overlay?.kind === 'day') page = <DayView day={overlay.day} onBack={back} />
  else if (overlay?.kind === 'settings') page = <Settings onBack={back} onSignedOut={() => go('home')} />
  else if (overlay?.kind === 'boss') page = <Boss onBack={back} />
  else if (tab === 'home') page = <Home goTab={() => go('noti')} onProfile={toProfile} onBoss={() => setOverlay({ kind: 'boss' })} />
  else if (tab === 'search') page = <Search onOpenDay={(d) => setOverlay({ kind: 'day', day: d })} onProfile={toProfile} />
  else if (tab === 'noti') page = <Notifications key={notiTab.n} initialTab={notiTab.tab} onProfile={toProfile} onBoss={() => setOverlay({ kind: 'boss' })} />
  else if (tab === 'bm') page = <Bookmarks onProfile={toProfile} />
  else page = <Profile onSettings={() => setOverlay({ kind: 'settings' })} />

  return (
    <div className="app">
      <main className="page">{page}</main>
      <nav className="nav" aria-label="메뉴">
        <NavBtn icon="home" on={tab === 'home' && !overlay} onClick={() => go('home')} label="홈" />
        <NavBtn icon="search" on={tab === 'search' && !overlay} onClick={() => go('search')} label="검색" />
        <NavBtn icon="bell" on={tab === 'noti' && !overlay} onClick={() => go('noti')} label="알림" badge={reviews} />
        <NavBtn icon="bookmark" on={tab === 'bm' && !overlay} onClick={() => go('bm')} label="북마크" />
        <NavBtn icon="user" on={tab === 'me' && !overlay} onClick={() => go('me')} label="프로필" />
      </nav>
      <DemoBar onGo={demoGo} />
      <WordSheet />
      <LoginPrompt />
      {msg && <Toast msg={msg} onDone={() => toast(null)} />}
    </div>
  )
}

function NavBtn({ icon, on, onClick, label, badge }: { icon: 'home' | 'search' | 'bell' | 'bookmark' | 'user'; on: boolean; onClick: () => void; label: string; badge?: number }) {
  return (
    <button onClick={onClick} aria-label={label} aria-current={on ? 'page' : undefined}>
      <Icon name={icon} size={26} fill={on && icon !== 'search'} strokeWidth={on ? 2.2 : 1.75} />
      {badge ? <span className="badge">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  )
}

function WordSheet() {
  const id = useWordSheet()
  const rate = useStore((s) => s.settings.rate)
  const w = id ? WORD.get(id) : undefined
  useEffect(() => {
    if (w) speakWord(w, rate)
  }, [w, rate])
  if (!w) return null
  return (
    <div className="sheet-bg" onClick={() => openWord(null)}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="w">
          {w.word}
          <button className="iconbtn" style={{ margin: 0, color: 'var(--accent)' }} onClick={() => speakWord(w, rate)} aria-label="발음">
            <Icon name="speaker" size={22} />
          </button>
        </div>
        <div className="hn" style={{ marginTop: 4 }}>
          Day {w.day}
        </div>
        <div className="m">{plainMeaning(w.meaning)}</div>
        <button className="btn block lg" style={{ marginTop: 20 }} onClick={() => openWord(null)}>
          닫기
        </button>
      </div>
    </div>
  )
}
