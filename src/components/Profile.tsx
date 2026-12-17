import { useState } from 'react'
import { DAYS, TOTAL } from '../lib/data'
import { addDays } from '../lib/date'
import { GRADUATED, isMastered } from '../lib/srs'
import { currentDay, level, streakAlive, today, useStore } from '../lib/store'
import { useAccount } from '../lib/account'
import { Icon } from './icons'
import { openLogin } from './Login'
import { BackBar, Tabs } from './ui'

export function Profile({ onBack, onSettings }: { onBack?: () => void; onSettings: () => void }) {
  const s = useStore((x) => x)
  const [tab, setTab] = useState<'map' | 'log'>('map')
  const acc = useAccount()
  const cards = Object.values(s.cards)
  const learned = cards.length
  const mastered = cards.filter(isMastered).length
  const graduated = cards.filter((c) => c.stage >= GRADUATED).length
  const doneDays = Object.values(s.days).filter((r) => r.phase === 'done').length
  const cur = currentDay(s)
  const t = today(s)
  const joined = Object.values(s.days).map((r) => r.startedOn).sort()[0] ?? t
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13))
  const max = Math.max(10, ...last14.map((d) => (s.log[d]?.rev ?? 0) + (s.log[d]?.nw ?? 0)))
  return (
    <>
      {onBack && <BackBar title="토익 900 가즈아" sub={`외운 단어 ${learned.toLocaleString()}개`} onBack={onBack} />}
      <div className="banner" />
      <div className="prof-top">
        <div className="pav">🐣</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
          {acc.enabled && acc.loaded && !acc.signedIn && (
            <button className="btn" onClick={openLogin}>
              로그인
            </button>
          )}
          <button className="btn line" onClick={onSettings}>
            설정
          </button>
        </div>
      </div>
      <div className="prof">
        <div className="n">토익 900 가즈아</div>
        <div className="h">@me · Lv.{level(s.xp)}</div>
        <div style={{ marginTop: 12 }}>ETS 토익 기출 보카 30 Day 정복중 📚 매일 탐라 3번 + 멘션 퀴즈</div>
        <div className="meta">
          <span>
            <Icon name="flame" size={16} /> 연속 {streakAlive(s) ? s.streak.count : 0}일 (최고 {s.streak.best}일)
          </span>
          <span>
            <Icon name="calendar" size={16} /> {joined.slice(0, 4)}년 {Number(joined.slice(5, 7))}월 가입
          </span>
        </div>
        <div className="ff">
          <span>
            <b>{doneDays}</b> / 30 Day
          </span>
          <span>
            <b>{learned.toLocaleString()}</b> 팔로워
          </span>
          <span>
            <b>{mastered.toLocaleString()}</b> 14일+ 기억
          </span>
          <span>
            <b>{graduated}</b> 졸업
          </span>
        </div>
      </div>
      <Tabs
        items={[
          { key: 'map', label: '30 Day 지도' },
          { key: 'log', label: '기록' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'map' ? (
        <>
          <div className="grid30">
            {DAYS.map((d) => (
              <div key={d.day} className={s.days[d.day]?.phase === 'done' ? 'done' : d.day === cur ? 'now' : ''}>
                {d.day}
              </div>
            ))}
          </div>
          <div className="trd" style={{ padding: '0 16px 24px', marginTop: 0 }}>
            파란 칸 = 완주 · 테두리 = 오늘 · 팔로워 = 학습한 단어 ({learned.toLocaleString()} / {TOTAL.toLocaleString()})
          </div>
        </>
      ) : (
        <div style={{ padding: '16px 0 24px' }}>
          <div className="chart">
            {last14.map((d) => {
              const l = s.log[d]
              return (
                <div key={d}>
                  <i style={{ height: `${((l?.rev ?? 0) / max) * 100}%` }} />
                  <i className="nw" style={{ height: `${((l?.nw ?? 0) / max) * 100}%` }} />
                  <span>{Number(d.slice(8))}</span>
                </div>
              )
            })}
          </div>
          <div className="trd" style={{ padding: '0 16px' }}>
            <span style={{ color: 'var(--accent)' }}>■</span> 복습 <span style={{ color: 'var(--like)', marginLeft: 8 }}>■</span> 새 단어 · 최근 14일
          </div>
        </div>
      )}
    </>
  )
}
