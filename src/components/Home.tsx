import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dayInfo, LAST_DAY, TOTAL, wordsOfDay } from '../lib/data'
import { BOT } from '../lib/personas'
import { makeQuestion, pickType } from '../lib/quiz'
import {
  advancePhase,
  bossAvailable,
  weekWrong,
  answerDayQuiz,
  currentDay,
  doneToday,
  feedOrder,
  justFinished,
  reviewRemaining,
  getScroll,
  saveScroll,
  streakAlive,
  startDay,
  toggleLike,
  toggleMark,
  useStore,
  type Phase,
} from '../lib/store'
import { usePosts } from '../lib/usePosts'
import { BossSpaceCard } from './Boss'
import { Feed } from './Feed'
import { round1Finished } from './Login'
import { Icon } from './icons'
import { MentionQuiz } from './MentionQuiz'
import { Confetti, NameLine, Tabs, TopBar } from './ui'

type HomeTab = 'feed' | 'quiz'

const ROUND: Record<string, number> = { p1: 1, p2: 2, p3: 3 }

export function Home({ goTab, onProfile, onBoss }: { goTab: (t: 'noti') => void; onProfile: () => void; onBoss: () => void }) {
  const cur = useStore(currentDay)
  const started = useStore((s) => (cur ? !!s.days[cur] : false))
  const done = useStore(doneToday)
  const [preview, setPreview] = useState<number | null>(null)

  // 오늘 이미 1 Day를 끝냈고 다음 Day를 아직 안 열었으면 → 완료 화면
  const showDone = !started && done.length > 0 && preview !== cur
  useEffect(() => {
    if (cur && !started && !showDone) startDay(cur)
  }, [cur, started, showDone])

  const header = (children?: React.ReactNode) => (
    <TopBar
      logo
      left={
        <button className="me" onClick={onProfile} aria-label="프로필">
          🐣
        </button>
      }
      right={<StreakBadge />}
    >
      {children}
    </TopBar>
  )

  if (!cur && done.length > 0 && preview !== -1) return <>{header()}<DoneToday day={Math.max(...done)} onPreview={() => setPreview(-1)} /></>
  if (!cur) return <>{header()}<AllDone /></>
  if (showDone) return <>{header()}<DoneToday day={Math.max(...done)} onPreview={() => setPreview(cur)} /></>
  if (!started) return header()
  return <DayHome day={cur} header={header} goTab={goTab} onBoss={onBoss} />
}

function StreakBadge() {
  const streak = useStore((s) => (streakAlive(s) ? s.streak.count : 0))
  if (!streak) return null
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontWeight: 700, fontSize: 15, color: 'var(--like)' }} title="연속 학습일">
      <Icon name="flame" size={18} fill />
      {streak}
    </span>
  )
}

function DayHome({ day, header, goTab, onBoss }: { day: number; header: (c?: React.ReactNode) => React.ReactNode; goTab: (t: 'noti') => void; onBoss: () => void }) {
  const run = useStore((s) => s.days[day])!
  const phase = run.phase
  const [tab, setTab] = useState<HomeTab>(phase === 'quiz' ? 'quiz' : 'feed')
  // 회차가 실제로 바뀔 때만 맨 위로. 다른 탭에 갔다 돌아와 다시 그려질 때는 하지 않는다
  // (자식인 탐라가 먼저 이어보기 위치로 스크롤한 걸 여기서 0으로 덮어쓰던 문제)
  const prevPhase = useRef(phase)
  useEffect(() => {
    if (prevPhase.current === phase) return
    prevPhase.current = phase
    setTab(phase === 'quiz' ? 'quiz' : 'feed')
    window.scrollTo(0, 0)
  }, [phase])
  const solved = run.quiz ? Object.keys(run.quiz.graded).length : 0
  const total = wordsOfDay(day).length
  const items = [
    { key: 'feed' as const, label: phase === 'quiz' ? '탐라 ✓' : `탐라 ${ROUND[phase] ?? 3}/3` },
    { key: 'quiz' as const, label: phase === 'quiz' ? `퀴즈 ${solved}/${total}` : '퀴즈' },
  ]
  return (
    <>
      {header(<Tabs items={items} value={tab} onChange={setTab} />)}
      {tab === 'feed' ? (
        phase === 'quiz' ? (
          <Notice title="탐라 3번 다 봤어요 👏" text="이제 퀴즈 탭에서 트친들 멘션에 답하면 오늘 끝이에요." action="퀴즈 하러 가기" onAction={() => setTab('quiz')} />
        ) : (
          <DayFeed key={phase} day={day} phase={phase} goTab={goTab} onBoss={onBoss} />
        )
      ) : phase === 'quiz' ? (
        <DayQuiz day={day} />
      ) : (
        <Notice title="아직 잠겨 있어요 🔒" text={`탐라를 3번 다 보면 열려요. 지금 ${ROUND[phase]}/3회차 보는 중!`} action="탐라로 돌아가기" onAction={() => setTab('feed')} />
      )}
    </>
  )
}

const PIN_TEXT: Record<string, string> = {
  p1: '1회차: 뜻 보면서 쭉 스크롤 ㄱㄱ\n아는 단어는 ♥, 헷갈리면 북마크 (북마크만 3회차에 또 나옴)',
  p2: '2회차: 이번엔 뜻이 가려져 있음\n먼저 떠올려보고 \'번역 보기\'로 확인',
  p3: '3회차: 북마크한 헷갈리는 단어만 모아왔음\n이것만 보면 퀴즈 열림 🔓',
}

function DayFeed({ day, phase, goTab, onBoss }: { day: number; phase: Phase; goTab: (t: 'noti') => void; onBoss: () => void }) {
  const boss = useStore(bossAvailable)
  const bossCount = useStore((s) => weekWrong(s).length)
  const bossBest = useStore((s) => s.boss.best)
  const run = useStore((s) => s.days[day])!
  const rate = useStore((s) => s.settings.rate)
  const reviews = useStore(reviewRemaining)
  const getPost = usePosts([day])
  const [ids] = useState(() => feedOrder(day, phase, run))
  const [atEnd, setAtEnd] = useState(false)
  const onPosition = useCallback((i: number) => saveScroll(day, phase, i), [day, phase])
  const onEnd = useCallback(() => {
    setAtEnd(true)
    if (phase === 'p1') round1Finished(day) // 1회차를 끝까지 내리면 로그인 권유
  }, [day, phase])
  const nextCount = phase === 'p2' ? feedOrder(day, 'p3', run).length : 0
  const nextLabel = phase === 'p1' ? `2회차 게시물 ${ids.length}개 보기` : phase === 'p2' && nextCount ? `3회차 게시물 ${nextCount}개 보기` : '퀴즈 열기'
  const info = dayInfo(day)
  return (
    <>
      {atEnd && (
        <div className="pill">
          <button onClick={() => advancePhase(day)}>
            <Icon name="up" size={16} strokeWidth={2.5} />
            {nextLabel}
          </button>
        </div>
      )}
      <div className="ctx">
        <span className="ci">
          <Icon name="pin" size={14} strokeWidth={2} />
        </span>
        고정됨
      </div>
      <div className="post">
        <div className="av" style={{ background: BOT.bg }}>
          V
        </div>
        <div className="bd">
          <NameLine p={BOT} time={`Day ${day}`} />
          <div className="tx">
            <b>Day {day} · {info.title.replace(/^(LC|RC)\s*/, '')}</b> ({ids.length}개){'\n'}
            {PIN_TEXT[phase]}
          </div>
          {reviews > 0 && (
            <div className="qt" onClick={() => goTab('noti')}>
              <div className="tx">
                🔔 복습 멘션 <b>{reviews}개</b>가 와 있어요. 먼저 답하면 덜 까먹음!
              </div>
              <span className="trlink">알림 탭에서 답하기</span>
            </div>
          )}
          {boss && (
            <div style={{ marginTop: 12 }}>
              <BossSpaceCard count={bossCount} best={bossBest} onJoin={onBoss} />
            </div>
          )}
        </div>
      </div>
      <Feed
        ids={ids}
        getPost={getPost}
        hide={phase !== 'p1'}
        liked={run.liked}
        marked={run.marked}
        onLike={(id) => toggleLike(day, id)}
        onMark={(id) => toggleMark(day, id)}
        rate={rate}
        startAt={getScroll(day, phase)}
        onPosition={onPosition}
        onEnd={onEnd}
      />
      <div className="end">
        <h3>{ROUND[phase]}회차 끝 👏</h3>
        <div>
          ♥ 외웠어요 {run.liked.length} · 북마크 {run.marked.length}
        </div>
        <button className="btn blue lg" style={{ marginTop: 20, padding: '0 28px' }} onClick={() => advancePhase(day)}>
          {nextLabel}
        </button>
      </div>
    </>
  )
}

function DayQuiz({ day }: { day: number }) {
  const run = useStore((s) => s.days[day])!
  const settings = useStore((s) => s.settings)
  const getPost = usePosts([day])
  const quiz = run.quiz!
  const id = quiz.queue[0]
  const attempt = quiz.attempts[id] ?? 0
  const post = getPost(id)
  const q = useMemo(() => {
    if (!id || !post) return null
    const word = wordsOfDay(day).find((w) => w.id === id)!
    return makeQuestion(id, pickType({ mode: 'day', word, attempt, liked: run.liked.includes(id), post }), post)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt, !!post])
  if (!id || !q) return null
  return <MentionQuiz key={`${id}-${attempt}`} q={q} post={post} autoSpeak={settings.autoSpeak} rate={settings.rate} combo={quiz.combo} onDone={(ok) => answerDayQuiz(day, id, ok, attempt)} />
}

function Notice({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{text}</p>
      <button className="btn blue lg" onClick={onAction}>
        {action}
      </button>
    </div>
  )
}

function DoneToday({ day, onPreview }: { day: number; onPreview: () => void }) {
  const run = useStore((s) => s.days[day])
  const streak = useStore((s) => s.streak.count)
  const learned = useStore((s) => Object.keys(s.cards).length)
  const q = run?.quiz
  const acc = q ? Math.round((q.correct / q.total) * 100) : 0
  const wrong = q ? Object.entries(q.graded).filter(([, ok]) => !ok).map(([id]) => wordsOfDay(day).find((w) => w.id === id)!.word) : []
  const fresh = Date.now() - justFinished.at < 8000
  return (
    <>
      {fresh && <Confetti />}
      <div className="trend" style={{ paddingTop: 16 }}>
        <div className="k">1 · 대한민국에서 트렌드 중</div>
        <div className="v">#Day{day}완주</div>
        <div className="k">
          첫 시도 정답률 {acc}% · 최고 {q?.maxCombo ?? 0}연속 · 🔥 {streak}일째
        </div>
      </div>
      <div className="trend">
        <div className="k">2 · 내일 복습 멘션 예정</div>
        <div className="v">{wrong.length ? wrong.slice(0, 3).map((w) => `#${w.replace(/\s+/g, '')}`).join(' ') : '#틀린단어없음'}</div>
        <div className="k">{wrong.length > 3 ? `외 ${wrong.length - 3}개 · ` : ''}헷갈린 단어는 내일 알림으로 다시 물어볼게요</div>
      </div>
      <div className="trend">
        <div className="k">3 · 실시간</div>
        <div className="v">팔로워 {learned.toLocaleString()}명</div>
        <div className="k">
          외운 단어 {learned.toLocaleString()} / {TOTAL.toLocaleString()}
        </div>
      </div>
      <div className="end">
        <h3>오늘 할 일 끝! 🎉</h3>
        <div>1·3·7·14·30·60일 뒤에 알림으로 다시 물어봐요</div>
        {day < LAST_DAY && (
          <button className="btn line" style={{ marginTop: 20 }} onClick={onPreview}>
            여유 있으면 Day {day + 1} 미리 보기
          </button>
        )}
      </div>
    </>
  )
}

function AllDone() {
  return (
    <div className="empty">
      <h2>30 Day 완주 🏆</h2>
      <p>이제 알림 탭의 복습 멘션만 꾸준히 답하면 돼요.</p>
    </div>
  )
}
