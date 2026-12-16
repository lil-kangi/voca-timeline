import { useMemo, useState } from 'react'
import { DAYS, WORDS, plainMeaning } from '../lib/data'
import { currentDay, useStore } from '../lib/store'
import { openWord } from '../lib/wordSheet'
import { Icon } from './icons'
import { Tabs, TopBar } from './ui'

export function Search({ onOpenDay, onProfile }: { onOpenDay: (day: number) => void; onProfile: () => void }) {
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<'days' | 'words'>('days')
  const days = useStore((s) => s.days)
  const cur = useStore(currentDay)
  const results = useMemo(() => {
    const k = q.trim().toLowerCase()
    if (!k) return []
    return WORDS.filter((w) => w.word.toLowerCase().includes(k) || w.meaning.includes(k)).slice(0, 60)
  }, [q])
  return (
    <>
      <TopBar
        left={
          <button className="me" onClick={onProfile} aria-label="프로필">
            🐣
          </button>
        }
        title={
          <label className="searchbox" style={{ margin: 0, width: '100%' }}>
            <Icon name="search" size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="단어 검색" />
          </label>
        }
      >
        {!q && (
          <Tabs
            items={[
              { key: 'days', label: 'Day 목록' },
              { key: 'words', label: '전체 단어' },
            ]}
            value={tab}
            onChange={setTab}
          />
        )}
      </TopBar>
      {q ? (
        results.length ? (
          results.map((w) => (
            <button className="item" key={w.id} onClick={() => openWord(w.id)}>
              <div style={{ minWidth: 0 }}>
                <div className="t">{w.word}</div>
                <div className="s">{plainMeaning(w.meaning)}</div>
              </div>
              <span className="r">Day {w.day}</span>
            </button>
          ))
        ) : (
          <div className="empty">
            <h2>"{q}" 검색 결과 없음</h2>
            <p>철자를 확인하거나 한글 뜻으로 검색해 보세요.</p>
          </div>
        )
      ) : tab === 'days' ? (
        DAYS.map((d) => {
          const r = days[d.day]
          const isDone = r?.phase === 'done'
          const isNow = d.day === cur
          const locked = !isDone && !isNow
          return (
            <button className="item" key={d.day} onClick={() => !locked && onOpenDay(d.day)} disabled={locked} style={{ opacity: locked ? 0.55 : 1 }}>
              <div className={`dn ${isDone ? 'done' : isNow ? 'now' : ''}`}>{d.day}</div>
              <div style={{ minWidth: 0 }}>
                <div className="t">{d.title}</div>
                <div className="s">
                  {d.count}단어{isDone ? ' · 완주' : isNow && r ? ` · ${r.phase === 'quiz' ? '퀴즈 중' : `${r.phase.slice(1)}/3회차`}` : ''}
                </div>
              </div>
              <span className="r">{isDone ? '다시 보기' : isNow ? <b style={{ color: 'var(--accent)' }}>오늘</b> : <Icon name="lock" size={16} />}</span>
            </button>
          )
        })
      ) : (
        <WordList />
      )}
    </>
  )
}

function WordList() {
  const cards = useStore((s) => s.cards)
  const learned = WORDS.filter((w) => cards[w.id])
  if (!learned.length)
    return (
      <div className="empty">
        <h2>아직 외운 단어가 없어요</h2>
        <p>Day를 끝내면 여기에 쌓여요.</p>
      </div>
    )
  return (
    <>
      {learned.map((w) => (
        <button className="item" key={w.id} onClick={() => openWord(w.id)}>
          <div style={{ minWidth: 0 }}>
            <div className="t">{w.word}</div>
            <div className="s">{plainMeaning(w.meaning)}</div>
          </div>
          <span className="r">Day {w.day}</span>
        </button>
      ))}
    </>
  )
}
