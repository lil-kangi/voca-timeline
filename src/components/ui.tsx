import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Icon, Logo, Verified } from './icons'
import type { Persona } from '../lib/personas'

/** "**word**" → 파란 링크색 단어 (탭하면 onWord) */
export function Rich({ text, onWord }: { text: string; onWord?: () => void }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <span
            key={i}
            className="w"
            onClick={(e) => {
              e.stopPropagation()
              onWord?.()
            }}
          >
            {p.slice(2, -2)}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

/** 볼드 처리만 (문장 속 강조) */
export function Bold({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return <>{parts.map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : <Fragment key={i}>{p}</Fragment>))}</>
}

export function Avatar({ p, small }: { p: Persona; small?: boolean }) {
  const isText = /^[A-Z]$/.test(p.emoji)
  return (
    <div className={`av ${small ? 'sm' : ''}`} style={{ background: p.bg }} aria-hidden>
      {isText ? p.emoji : <span style={{ color: 'initial' }}>{p.emoji}</span>}
    </div>
  )
}

export function NameLine({ p, time, more = true }: { p: Persona; time?: string; more?: boolean }) {
  return (
    <div className="ph">
      <span className="nm">{p.name}</span>
      {p.verified && <Verified />}
      <span className="hn">
        @{p.handle}
        {time ? ` · ${time}` : ''}
      </span>
      {more && (
        <span className="more">
          <Icon name="more" size={18.75} />
        </span>
      )}
    </div>
  )
}

/** X 홈 헤더: 내 프로필 | 로고 | 오른쪽 */
export function TopBar({ left, title, right, children, logo }: { left?: ReactNode; title?: ReactNode; right?: ReactNode; children?: ReactNode; logo?: boolean }) {
  return (
    <header className="hdr">
      <div className="hdr-bar">
        <div>{left}</div>
        <div className="hdr-title">{logo ? <Logo /> : title}</div>
        <div>{right}</div>
      </div>
      {children}
    </header>
  )
}

export function BackBar({ title, sub, onBack, right, children }: { title: ReactNode; sub?: ReactNode; onBack: () => void; right?: ReactNode; children?: ReactNode }) {
  return (
    <header className="hdr">
      <div className="hdr-bar left">
        <button className="iconbtn" onClick={onBack} aria-label="뒤로">
          <Icon name="back" size={20} />
        </button>
        <div className="hdr-title">
          {title}
          {sub && <small>{sub}</small>}
        </div>
        <div>{right}</div>
      </div>
      {children}
    </header>
  )
}

export function Tabs<T extends string>({ items, value, onChange }: { items: { key: T; label: ReactNode; count?: number | string }[]; value: T; onChange: (k: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button key={it.key} className={value === it.key ? 'on' : ''} onClick={() => onChange(it.key)} role="tab" aria-selected={value === it.key}>
          <span>
            {it.label}
            {it.count !== undefined && <span className="cnt">{it.count}</span>}
          </span>
        </button>
      ))}
    </div>
  )
}

export function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2400)
    return () => clearTimeout(t)
  }, [msg, onDone])
  return <div className="toast">{msg}</div>
}

export function Confetti({ n = 60 }: { n?: number }) {
  const [pieces] = useState(() =>
    Array.from({ length: n }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      dur: 2 + Math.random() * 1.6,
      color: ['#1d9bf0', '#f91880', '#00ba7c', '#ffd400', '#7856ff'][i % 5],
    })),
  )
  const [show, setShow] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 4000)
    return () => clearTimeout(t)
  }, [])
  if (!show) return null
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 80, overflow: 'hidden' }} aria-hidden>
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{
            position: 'absolute',
            top: -12,
            left: `${p.left}%`,
            width: 7,
            height: 12,
            borderRadius: 2,
            background: p.color,
            animation: `fall ${p.dur}s linear ${p.delay}s forwards`,
          }}
        />
      ))}
      <style>{'@keyframes fall{to{transform:translateY(110vh) rotate(720deg)}}'}</style>
    </div>
  )
}
