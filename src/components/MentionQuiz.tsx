import { useEffect, useMemo, useRef, useState } from 'react'
import { plainMeaning, type Post } from '../lib/data'
import { BOT, fakePoll, fakeVotes, personaFor, xnum } from '../lib/personas'
import { checkSpell, type Question } from '../lib/quiz'
import { hangulToQwerty } from '../lib/hangul'
import { hash } from '../lib/rand'
import { loadDayAudio, speakWord } from '../lib/tts'
import { Icon } from './icons'
import { Avatar, Bold, NameLine, Rich } from './ui'

const T = {
  meaning: [
    '트친들 급해요 ㅜㅜ **{w}** 뜻 뭐였더라?? 투표 부탁',
    '아까 탐라에서 본 **{w}**... 분명 봤는데 기억이 안 남ㅋㅋ',
    '**{w}** 이거뭐였지생각날듯말듯',
    '팀장님 메일에 **{w}** 있는데 이거 무슨 뜻이지',
    '저 **{w}** 알 것 같은데 확인 한 번만 해주세요!!',
    '시험 전날 **{w}** 갑자기 하얘짐 (덜덜)',
    '**{w}** 뜻이…… 뭐였더라……',
    '헐 **{w}** 뭐였지',
    '**{w}** 뜻?\nㄴ 투표로 알려주세요',
  ],
  reverse: [
    '"{m}" 영어로 뭐였지?? 투표 ㄱㄱ',
    '"{m}" 영어로 목 끝까지 나왔는데 안 떠오름 ㅜ',
    '"{m}" 영어로 아는 트친 구해요',
    '"{m}" 영어로 뭐더라 분명 아는 단어인데',
    '오늘의 퀴즈: "{m}" 영어로 하면?',
  ],
  listen: [
    '방금 회의에서 들은 말인데 무슨 뜻이에요??',
    '이 발음 뭐라고 하는 거임 ㅜㅜ 들어보고 투표 좀',
    '외국 손님이 이렇게 말함.. 무슨 뜻??',
    '이어폰 너머로 들린 단어 (다시 들어도 모르겠음)',
    '헐 방금 들은 거 뭐였지',
  ],
  blank: [
    '메일 쓰다 막힘 ㅜ 이 빈칸에 뭐 들어가요??',
    '문제집 답지를 잃어버렸어요…… 빈칸 정답 아시는 분',
    '빈칸 채우기 또 틀릴 것 같음 도와줘',
    '빈칸에 뭐 들어감?\nㄴ 투표로 골라주세요',
  ],
  spell: [
    '선배님 ㅜ "{m}" 영어로 뭐였죠?? 답글로 알려주세요',
    '"{m}" 스펠링 뭐였더라.. 답글 부탁드려요',
    '"{m}" 영어로 써줄 트친 구해요 (답글로!)',
    '"{m}" 영어로 쓸 줄 아는 사람 답글 좀',
  ],
}

/** 빈칸 문제는 문장을 읽어야 해서 떠올리는 시간을 이만큼 더 준다 */
const BLANK_EXTRA_MS = 2000

const WRONG = ['아깝다 ㅜㅜ', '거의 맞았는데!', '괜찮아요 다음엔 맞힐 거예요', '헷갈릴 만했어요 ㅜ', '앗 이건 다시 보기!']

function pick(arr: string[], seed: string) {
  return arr[hash(seed) % arr.length]
}

type Props = {
  q: Question
  post?: Post
  autoSpeak: boolean
  rate: number
  combo: number
  when?: string // "3일 전 트윗" 등
  /** 제한 시간(초, 설정). 0이면 제한 없이 선지를 바로 보여 준다. 선지 문제는 이 시간 안에 떠올려야 선지가 열리고, 열린 뒤에도 이 시간 안에 골라야 한다 */
  limit: number
  onDone: (correct: boolean) => void
}

export function MentionQuiz({ q, post, autoSpeak, rate, combo, when, limit: limitSec, onDone }: Props) {
  const p = personaFor(q.id + '#q' + q.type)
  const [picked, setPicked] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<boolean | null>(null)
  // 선지를 보기 전에 먼저 떠올리기 (소거법으로 맞히는 것 막기)
  const timed = q.type !== 'spell' && limitSec > 0
  const recallMs = limitSec * 1000 + (q.type === 'blank' ? BLANK_EXTRA_MS : 0)
  const pickMs = limitSec * 1000
  const [open, setOpen] = useState(!timed)
  // 듣기는 발음이 끝난 뒤부터 시간을 잰다
  const [armed, setArmed] = useState(!timed || q.type !== 'listen')
  const [missed, setMissed] = useState<'time' | 'pick' | 'skip' | null>(null)
  const limit = open ? pickMs : recallMs
  const [left, setLeft] = useState(recallMs)
  const inputRef = useRef<HTMLInputElement>(null)
  const meaning = plainMeaning(q.word.meaning)
  const correctIdx = q.options.indexOf(q.answer)
  const pcts = useMemo(() => fakePoll(q.id, Math.max(q.options.length, 2), correctIdx), [q.id, q.options.length, correctIdx])
  const votes = fakeVotes(q.id)
  const hoursLeft = (hash(q.id + '#left') % 23) + 1 // 제한 시간이 없을 때: X 투표처럼 '남은 시간' (문제마다 1~23시간)
  const text = pick(T[q.type], q.id).replace('{w}', q.word.word).replace('{m}', meaning)

  // Day 퀴즈·복습은 그 단어 Day의 발음 묶음을 받아 둔다 (같은 Day 문제가 이어서 나오므로)
  useEffect(() => loadDayAudio(q.word.day), [q.word.day])
  useEffect(() => {
    if (q.type === 'listen') {
      const t = setTimeout(() => speakWord(q.word, rate, () => setArmed(true)), 200)
      const safety = setTimeout(() => setArmed(true), 4000) // 소리가 막혀 끝 신호가 안 와도 시작
      return () => {
        clearTimeout(t)
        clearTimeout(safety)
      }
    }
    if (autoSpeak && q.type === 'meaning') {
      const t = setTimeout(() => speakWord(q.word, rate), 200)
      return () => clearTimeout(t)
    }
    if (q.type === 'spell') {
      const t = setTimeout(() => inputRef.current?.focus(), 80)
      return () => clearTimeout(t)
    }
  }, [q, autoSpeak, rate])

  const finish = (ok: boolean) => {
    setResult(ok)
    if (ok) {
      if (autoSpeak && q.type !== 'meaning' && q.type !== 'listen') speakWord(q.word, rate)
      setTimeout(() => onDone(true), 750)
    }
  }
  const giveUp = (why: 'time' | 'pick' | 'skip') => {
    if (result !== null) return
    setMissed(why)
    finish(false)
  }
  const reveal = () => {
    if (result !== null || open) return
    setOpen(true)
  }
  // 떠올리기 5초(빈칸 7초) → (선지 열림) → 고르기 5초
  useEffect(() => {
    setLeft(limit)
    if (!timed || !armed || result !== null) return
    const end = Date.now() + limit
    const t = setInterval(() => {
      const ms = end - Date.now()
      setLeft(Math.max(0, ms))
      if (ms <= 0) {
        clearInterval(t)
        giveUp(open ? 'pick' : 'time')
      }
    }, 100)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, armed, result])
  const bar = timed && result === null && (
    <div className="recall-bar" aria-hidden key={`${open}-${armed}`}>
      <i style={{ animationDuration: `${limit}ms`, animationPlayState: armed ? 'running' : 'paused' }} />
    </div>
  )

  const vote = (i: number) => {
    if (result !== null || !open) return
    setPicked(i)
    finish(q.options[i] === q.answer)
  }
  const submit = () => {
    if (result !== null || !typed.trim()) return
    const v = hangulToQwerty(typed) // 조합 중에 바로 답글을 눌러도 영문으로
    setTyped(v)
    finish(checkSpell(q, v))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inInput = (e.target as HTMLElement)?.tagName === 'INPUT'
      if (result === false && (e.key === 'Enter' || (!inInput && e.key === ' '))) {
        e.preventDefault()
        onDone(false)
        return
      }
      if (!inInput && result === null && !open && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        reveal()
        return
      }
      if (!inInput && result === null && /^[1-4]$/.test(e.key) && q.options.length) vote(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="fadein">
      <div className="detail">
        <div className="top">
          <Avatar p={p} />
          <div className="names" style={{ flex: 1 }}>
            <NameLine p={p} more={false} />
          </div>
          <span className="hn" style={{ fontSize: 13 }}>
            {when ?? '방금'}
          </span>
        </div>
        <div className="big">
          <span className="lk">@나</span> <Bold text={text} />
        </div>

        {q.type === 'listen' && (
          <button type="button" className="audio" style={{ width: '100%' }} onClick={() => speakWord(q.word, rate)} aria-label="다시 듣기">
            <span className="pb">
              <Icon name="play" size={20} fill />
            </span>
            <span className="wave">
              {Array.from({ length: 28 }, (_, i) => (
                <i key={i} style={{ height: `${20 + ((hash(q.id + i) % 80) * 0.8)}%` }} />
              ))}
            </span>
          </button>
        )}
        {q.type === 'blank' && q.blankSentence && (
          <div className="sentence">
            {q.blankSentence.split('_____').map((s, i, a) => (
              <span key={i}>
                {s}
                {i < a.length - 1 && <span className="blank">{result !== null ? q.word.word : ' '}</span>}
              </span>
            ))}
            <div className="hn" style={{ marginTop: 6, fontSize: 13 }}>
              빈칸 뜻: {meaning}
            </div>
          </div>
        )}

        {q.type !== 'spell' && !open && result === null && (
          <div className="poll recall">
            {bar}
            <div className="recall-opts" aria-hidden>
              {q.options.map((o) => (
                <div key={o} className="po">
                  {o}
                </div>
              ))}
            </div>
            <div className="recall-cover">
              <button type="button" className="btn blue" onClick={reveal}>
                떠올랐어요
              </button>
              <button type="button" className="lk" onClick={() => giveUp('skip')}>
                모르겠어요
              </button>
            </div>
          </div>
        )}
        {q.type !== 'spell' && (open || result !== null) && (
          <div className="poll recall">
            {open && bar}
            {q.options.map((o, i) =>
              result === null ? (
                <button key={o} className="po" onClick={() => vote(i)}>
                  {o}
                </button>
              ) : (
                <div key={o} className={`pr ${i === correctIdx ? 'win' : ''} ${i === picked && i !== correctIdx ? 'mine' : ''}`}>
                  <i style={{ width: `${pcts[i]}%` }} />
                  <span className="po-t">
                    {o}
                    {i === correctIdx && <Icon name="check" size={16} strokeWidth={3} />}
                  </span>
                  <span className="po-p">
                    {i === picked && <small>내 투표 · </small>}
                    {pcts[i]}%
                  </span>
                </div>
              ),
            )}
          </div>
        )}
        <div className="pmeta">
          {q.type === 'spell' ? '답글로 정답을 알려 주세요' : `${xnum(votes)}표 · ${result !== null ? '최종 결과' : timed ? `${Math.ceil(left / 1000)}초 남음` : `${hoursLeft}시간 남음`}`}
          {q.type !== 'listen' && (
            <button className="lk" style={{ marginLeft: 8 }} onClick={() => speakWord(q.word, rate)}>
              🔊 발음
            </button>
          )}
        </div>
        {result === true && (
          <div className="pmeta" style={{ color: 'var(--rt)', fontWeight: 700 }}>
            ✓ 정답! {combo + 1 >= 2 ? `🔥 ${combo + 1}연속` : ''}
          </div>
        )}
        <div style={{ height: 12 }} />
      </div>

      {q.type === 'spell' && result !== null && (
        <div className="post fadein">
          <div className="av" style={{ background: '#ffd8a8' }}>
            <span style={{ color: 'initial' }}>🐣</span>
          </div>
          <div className="bd">
            <div className="ph">
              <span className="nm">나</span>
              <span className="hn">@me · 방금</span>
            </div>
            <div className="tx">
              <span className="lk">@{p.handle}</span> {typed}
            </div>
          </div>
        </div>
      )}

      {result === false && (
        <div className="post fadein">
          <div className="av" style={{ background: BOT.bg }}>
            V
          </div>
          <div className="bd">
            <NameLine p={BOT} time="방금" />
            <div className="tx">
              {missed === 'time' ? `${recallMs / 1000}초 안에 안 떠올랐으면 아직 못 외운 거예요!` : missed === 'pick' ? `고르는 데 ${pickMs / 1000}초가 넘으면 아직 헷갈리는 거예요!` : missed === 'skip' ? '괜찮아요, 지금 외우면 돼요.' : pick(WRONG, q.id)} <b>{q.word.word}</b> = <b>{meaning}</b>
              {'\n'}아까 이 트윗 기억나요? 이 단어는 퀴즈 끝에 한 번 더 나와요
            </div>
            {post && (
              <div className="qt">
                <div className="ph">
                  <Avatar p={personaFor(q.word.id, post.p)} small />
                  <span className="nm">{personaFor(q.word.id, post.p).name}</span>
                </div>
                <div className="tx">
                  <Rich text={post.tw} />
                </div>
                {post.en !== `**${q.word.word}**` && (
                  <div className="ko" style={{ marginTop: 6, color: 'var(--sub)' }}>
                    <Bold text={post.en} />
                  </div>
                )}
              </div>
            )}
            <button className="btn block lg" style={{ marginTop: 12 }} onClick={() => onDone(false)}>
              다음 멘션
            </button>
          </div>
        </div>
      )}

      {q.type === 'spell' && result === null && (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input
            ref={inputRef}
            value={typed}
            // 한글 자판으로 쳐도 영문으로 바꿔 넣는다. 조합 중에 값을 바꾸면 IME가 꼬이므로 조합이 끝난 뒤에 바꾼다
            onChange={(e) => {
              const v = e.target.value
              setTyped((e.nativeEvent as InputEvent).isComposing ? v : hangulToQwerty(v))
            }}
            onCompositionEnd={(e) => setTyped(hangulToQwerty(e.currentTarget.value))}
            // 이메일 입력 칸으로 알리면 안드로이드 키보드(삼성·Gboard)가 영문 자판으로 바뀐다
            inputMode="email"
            lang="en"
            placeholder="답글 게시하기"
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn blue" type="submit" disabled={!typed.trim()}>
            답글
          </button>
        </form>
      )}
    </div>
  )
}
