import { useEffect, useMemo, useState } from 'react'
import { WORD, plainMeaning } from '../lib/data'
import { diffDays } from '../lib/date'
import { BOT, personaFor } from '../lib/personas'
import { forcedQType, makeQuestion, pickType } from '../lib/quiz'
import { answerReview, bossAvailable, ensureReview, leeches, today, useStore, weekWrong } from '../lib/store'
import { BossSpaceCard } from './Boss'
import { usePosts } from '../lib/usePosts'
import { Icon } from './icons'
import { MentionQuiz } from './MentionQuiz'
import { QuizTimeGate } from './FeatureNews'
import { Avatar, NameLine, Tabs, TopBar } from './ui'

type NTab = 'all' | 'mention' | 'weak'

export function Notifications({ onProfile, onBoss, initialTab = 'mention' }: { onProfile: () => void; onBoss: () => void; initialTab?: NTab }) {
  const boss = useStore(bossAvailable)
  const bossCount = useStore((s) => weekWrong(s).length)
  const bossBest = useStore((s) => s.boss.best)
  const review = useStore((s) => s.review)
  const todayStr = useStore((s) => today(s))
  const leechIds = useStore(leeches)
  const [tab, setTab] = useState<NTab>(initialTab)

  useEffect(() => {
    ensureReview()
  }, [todayStr])

  const remaining = review?.date === todayStr ? review.queue.length : 0
  return (
    <>
      <TopBar
        title="알림"
        left={
          <button className="me" onClick={onProfile} aria-label="프로필">
            🐣
          </button>
        }
      >
        <Tabs
          items={[
            { key: 'all', label: '전체' },
            { key: 'mention', label: '멘션', count: remaining || undefined },
            { key: 'weak', label: '약점', count: leechIds.length || undefined },
          ]}
          value={tab}
          onChange={setTab}
        />
      </TopBar>
      {tab === 'mention' && <ReviewQuiz />}
      {tab === 'weak' && <WeakList ids={leechIds} />}
      {tab === 'all' && (
        <>
          {boss && (
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
              <BossSpaceCard count={bossCount} best={bossBest} onJoin={onBoss} />
            </div>
          )}
          <Activity />
        </>
      )}
    </>
  )
}

function ReviewQuiz() {
  const review = useStore((s) => s.review)
  const cards = useStore((s) => s.cards)
  const settings = useStore((s) => s.settings)
  const todayStr = useStore((s) => today(s))
  const id = review?.date === todayStr ? review.queue[0] : undefined
  const getPost = usePosts(id ? [WORD.get(id)!.day] : [])
  const attempt = id ? (review!.attempts[id] ?? 0) : 0
  const post = id ? getPost(id) : undefined
  const q = useMemo(() => {
    if (!id || !post) return null
    return makeQuestion(id, pickType({ mode: 'review', word: WORD.get(id)!, attempt, card: cards[id], post, types: settings.quizTypes }), post)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt, !!post, forcedQType(), settings.quizTypes.join()])

  if (!review || review.date !== todayStr) return null
  if (id && !q) return null // 트윗 문장 불러오는 중
  if (!id || !q) {
    return (
      <div className="empty">
        <h2>{review.total ? '오늘 복습 멘션 끝! 🎉' : '아직 여기에 아무것도 없어요'}</h2>
        <p>
          {review.total
            ? `${review.total}개 중 ${review.correct}개를 한 번에 맞혔어요. 내일 또 물어볼게요.`
            : 'Day를 하나 끝내면 다음 날부터 트친들이 복습 멘션을 보내요.'}
        </p>
      </div>
    )
  }
  const card = cards[id]
  const ago = card ? diffDays(todayStr, card.last ?? card.learnedOn) : 0
  const when = ago <= 0 ? '오늘' : ago === 1 ? '어제 트윗' : `${ago}일 전 트윗`
  const done = review.total - review.queue.length
  return (
    <>
      <div className="ctx" style={{ marginBottom: 0, paddingBottom: 4 }}>
        <span className="ci">
          <Icon name="bell" size={14} strokeWidth={2.2} />
        </span>
        복습 멘션 {done + 1} / {review.total}
        {review.combo >= 2 && <span style={{ color: 'var(--like)', marginLeft: 'auto' }}>🔥 {review.combo}연속</span>}
      </div>
      <QuizTimeGate>
        <MentionQuiz key={`${id}-${attempt}-${q.type}-${settings.quizTime}`} q={q} limit={settings.quizTime} post={post} autoSpeak={settings.autoSpeak} rate={settings.rate} combo={review.combo} when={when} onDone={(ok) => answerReview(id, ok, attempt)} />
      </QuizTimeGate>
    </>
  )
}

function WeakList({ ids }: { ids: string[] }) {
  const memos = useStore((s) => s.memos)
  const cards = useStore((s) => s.cards)
  if (!ids.length)
    return (
      <div className="empty">
        <h2>약점 단어 없음 💪</h2>
        <p>3번 넘게 틀린 단어가 여기 모여요. 아직 하나도 없어요!</p>
      </div>
    )
  return (
    <>
      {ids.map((id) => {
        const w = WORD.get(id)!
        const p = personaFor(id)
        return (
          <div className="post" key={id}>
            <Avatar p={p} />
            <div className="bd">
              <div className="ph">
                <span className="nm">{w.word}</span>
                <span className="hn">· {cards[id].lapses}번 틀림 · Day {w.day}</span>
              </div>
              <div className="tx">{plainMeaning(w.meaning)}</div>
              {memos[id] && <div className="trd">📝 {memos[id]}</div>}
            </div>
          </div>
        )
      })}
    </>
  )
}

function Activity() {
  const log = useStore((s) => s.log)
  const days = useStore((s) => s.days)
  const items: { date: string; text: string }[] = []
  for (const [d, r] of Object.entries(days)) if (r.doneOn) items.push({ date: r.doneOn, text: `Day ${d} 완주! 트렌드 1위 달성 🎉` })
  for (const [date, l] of Object.entries(log)) if (l.rev) items.push({ date, text: `복습 멘션 ${l.rev}개에 답함 (정답 ${l.ok}개)` })
  items.sort((a, b) => (a.date < b.date ? 1 : -1))
  if (!items.length)
    return (
      <div className="empty">
        <h2>아직 알림이 없어요</h2>
        <p>공부를 시작하면 여기에 기록이 쌓여요.</p>
      </div>
    )
  return (
    <>
      {items.slice(0, 40).map((it, i) => (
        <div className="post" key={i}>
          <div className="av" style={{ background: BOT.bg }}>
            V
          </div>
          <div className="bd">
            <NameLine p={BOT} time={it.date.slice(5).replace('-', '/')} />
            <div className="tx">{it.text}</div>
          </div>
        </div>
      ))}
    </>
  )
}
