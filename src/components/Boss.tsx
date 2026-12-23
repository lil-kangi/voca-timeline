import { useEffect, useMemo, useRef, useState } from 'react'
import { WORD, plainMeaning } from '../lib/data'
import { useIsAdmin } from '../lib/demo'
import { makeQuestion } from '../lib/quiz'
import { shuffle } from '../lib/rand'
import { finishBoss, getState, useStore, weekWrong } from '../lib/store'
import { speakWord } from '../lib/tts'
import { Icon } from './icons'
import { BackBar, Confetti } from './ui'

const LIMIT = 60
const BOSS = { name: '주간 보스 👹', handle: 'weekly_boss' }
const TAUNTS = ['이것도 모름?ㅋㅋ', '이번주에 틀린거잖아ㅋㅋㅋ', '빨리빨리~', '기억 안나지?', '이거 맞히면 인정', '3초 안에 가능?', '보스 체력 깎는 중 (흔들흔들)']

/** X 스페이스(라이브) 카드 */
export function BossSpaceCard({ count, best, onJoin }: { count: number; best: number; onJoin: () => void }) {
  return (
    <div className="space" onClick={onJoin} role="button">
      <div className="space-top">
        <span className="live">LIVE</span>
        <span>주간 보스 스페이스</span>
      </div>
      <div className="space-title">이번 주에 틀린 단어 {count}개로 보스 잡기 👹</div>
      <div className="space-sub">60초 타임어택 · 최고 기록 {best}</div>
      <button className="space-btn">참여하기</button>
    </div>
  )
}

export function Boss({ onBack }: { onBack: () => void }) {
  const [ids] = useState(() => shuffle(weekWrong(getState())))
  const rate = useStore((s) => s.settings.rate)
  // 자동 발음은 관리자(시연) 계정에서 먼저 확인한 뒤 모두에게 켠다
  const admin = useIsAdmin()
  const autoSpeak = useStore((s) => s.settings.autoSpeak) && admin
  const best = useStore((s) => s.boss.best)
  const [phase, setPhase] = useState<'ready' | 'play' | 'end'>('ready')
  const [queue, setQueue] = useState<string[]>(ids)
  const [killed, setKilled] = useState<string[]>([])
  const [missed, setMissed] = useState<string[]>([])
  const [left, setLeft] = useState(LIMIT)
  const [flash, setFlash] = useState<{ i: number; ok: boolean } | null>(null)
  const [n, setN] = useState(0)
  const ended = useRef(false)
  const hp = ids.length - killed.length
  const id = queue[0]
  const q = useMemo(() => (id ? makeQuestion(id, 'meaning') : null), [id, n]) // eslint-disable-line react-hooks/exhaustive-deps

  const missedRef = useRef<string[]>([])
  missedRef.current = missed
  const end = (k: string[]) => {
    if (ended.current) return
    ended.current = true
    setPhase('end')
    finishBoss(k.length, missedRef.current)
  }

  // '자동 발음'이 켜져 있으면 문제가 뜰 때 단어를 읽어 준다 (일일 퀴즈·복습과 같게)
  useEffect(() => {
    if (phase !== 'play' || !q || !autoSpeak) return
    const t = setTimeout(() => speakWord(q.word, rate), 200)
    return () => clearTimeout(t)
  }, [q, phase, autoSpeak]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase !== 'play') return
    const t = setInterval(() => setLeft((x) => x - 1), 1000)
    return () => clearInterval(t)
  }, [phase])
  useEffect(() => {
    if (phase === 'play' && left <= 0) end(killed)
  }, [left, phase]) // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (i: number) => {
    if (!q || flash) return
    const ok = q.options[i] === q.answer
    setFlash({ i, ok })
    setTimeout(() => {
      if (ended.current) return
      setFlash(null)
      setN((x) => x + 1)
      if (ok) {
        const k = [...killed, id]
        setKilled(k)
        const rest = queue.slice(1)
        setQueue(rest)
        if (!rest.length) end(k)
      } else {
        setMissed((m) => (m.includes(id) ? m : [...m, id]))
        setQueue([...queue.slice(1), id])
      }
    }, ok ? 280 : 650)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'play' && /^[1-4]$/.test(e.key)) answer(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const header = (
    <div className="space space-live">
      <div className="space-top">
        <span className="live">LIVE</span>
        <span>주간 보스 스페이스</span>
        <span className={`timer ${left <= 10 ? 'low' : ''}`}>0:{String(Math.max(0, left)).padStart(2, '0')}</span>
      </div>
      <div className="boss-row">
        <div className="boss-av">👹</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800 }}>{BOSS.name}</div>
          <div className="hp">
            <i style={{ width: `${(hp / Math.max(1, ids.length)) * 100}%` }} />
          </div>
          <div className="space-sub" style={{ marginTop: 4 }}>
            보스 체력 {hp} / {ids.length} · 처치 {killed.length}
          </div>
        </div>
      </div>
    </div>
  )

  if (phase === 'ready')
    return (
      <>
        <BackBar title="주간 보스 스페이스" onBack={onBack} />
        <div style={{ padding: 16 }}>
          <BossSpaceCard count={ids.length} best={best} onJoin={() => setPhase('play')} />
        </div>
        <div className="empty" style={{ paddingTop: 8 }}>
          <h2 style={{ fontSize: 23, lineHeight: '28px' }}>규칙</h2>
          <p>
            이번 주에 틀린 단어 {ids.length}개가 보스 체력이에요. 60초 안에 뜻을 맞히면 체력이 1씩 깎여요. 틀린 단어는 뒤로 다시 와요.
          </p>
          <button className="btn blue lg block" onClick={() => setPhase('play')}>
            스페이스 참여하기
          </button>
        </div>
      </>
    )

  if (phase === 'end') {
    const win = hp === 0
    const still = missed
    return (
      <>
        {win && <Confetti />}
        <BackBar title="주간 보스 스페이스" sub="종료됨" onBack={onBack} />
        <div className="trend" style={{ paddingTop: 16 }}>
          <div className="k">1 · 실시간 트렌드</div>
          <div className="v">{win ? '#주간보스처치 🏆' : '#보스도망감'}</div>
          <div className="k">
            {killed.length}개 처치 · {win ? `${LIMIT - left}초 만에 클리어` : `남은 체력 ${hp}`} · 최고 기록 {Math.max(best, killed.length)}
          </div>
        </div>
        <div className="trend">
          <div className="k">2 · 다시 볼 단어</div>
          <div className="v">{still.length ? still.slice(0, 4).map((x) => `#${WORD.get(x)!.word.replace(/\s+/g, '')}`).join(' ') : '#실수없음'}</div>
          <div className="k">{still.length ? '보스전에서 틀린 단어는 내일 복습 멘션으로 다시 와요' : '한 번도 안 틀렸어요 👏'}</div>
        </div>
        <div className="end">
          <h3>{win ? '보스 처치 완료! 🎉' : '다음 주에 복수하자 💪'}</h3>
          <div>보스 스페이스는 일주일에 한 번 열려요</div>
          <button className="btn lg" style={{ marginTop: 20, padding: '0 28px' }} onClick={onBack}>
            나가기
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      <BackBar title="주간 보스 스페이스" sub="LIVE" onBack={onBack} />
      <div style={{ padding: '12px 16px 0' }}>{header}</div>
      {q && (
        <div className="detail fadein" key={n}>
          <div className="top">
            <div className="av" style={{ background: '#2b0d1a' }}>
              👹
            </div>
            <div className="names" style={{ flex: 1 }}>
              <div className="ph">
                <span className="nm">{BOSS.name}</span>
                <span className="hn">@{BOSS.handle}</span>
              </div>
            </div>
          </div>
          <div className="big">
            <span className="lk">@나</span> {TAUNTS[n % TAUNTS.length]}
            {'\n'}
            <b style={{ fontSize: 24 }}>{q.word.word}</b>{' '}
            <button className="lk" onClick={() => speakWord(q.word, rate)} aria-label="발음">
              <Icon name="speaker" size={18} />
            </button>
          </div>
          <div className="poll">
            {q.options.map((o, i) => {
              let cls = 'po'
              if (flash) {
                if (o === q.answer) cls += ' po-ok'
                else if (i === flash.i) cls += ' po-no'
              }
              return (
                <button key={o} className={cls} onClick={() => answer(i)}>
                  {o}
                </button>
              )
            })}
          </div>
          <div className="pmeta">{flash && !flash.ok ? `${q.word.word} = ${plainMeaning(q.word.meaning)}` : '숫자키 1~4로도 고를 수 있어요'}</div>
        </div>
      )}
    </>
  )
}
