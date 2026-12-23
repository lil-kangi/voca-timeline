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
    '트친들 급해요ㅠㅠ **{w}** 뜻 뭐였더라?? 투표 부탁',
    '아까 탐라에서 본 **{w}**... 분명 봤는데 기억이 안 남ㅋㅋ',
    '**{w}** 이거뭐였지생각날듯말듯',
    '팀장님이 **{w}** 하라고 하셨는데 (뭘 하라는 거지)',
    '저 **{w}** 알 것 같은데 확인 한 번만 해주세요!!',
    '시험 전날 **{w}** 갑자기 하얘짐 (덜덜)',
    '**{w}** 뜻이…… 뭐였더라……',
    '헐 **{w}** 뭐였지',
    '**{w}** 뜻?\nㄴ 투표로 알려주세요',
  ],
  reverse: [
    '"{m}" 영어로 뭐였지?? 투표 ㄱㄱ',
    '{m}... 목끝까지 나왔는데 영단어가 안 떠오름ㅠ',
    '"{m}" 영어로 아는 트친 구해요 🙏',
    '상상: 바로 떠오름 / 현실: "{m}"가 영어로 뭐더라',
    '오늘의 퀴즈 ✔️ "{m}" 를 영어로 하면?',
  ],
  listen: [
    '방금 회의에서 들은 말인데 무슨 뜻이에요?? 🔊',
    '이 발음 뭐라고 하는 거임ㅠㅠ 들어보고 투표좀',
    '외국 손님이 이렇게 말함.. 무슨 뜻?? 🔊',
    '이어폰 너머로 들린 단어 (다시 들어도 모르겠음)',
    '헐 방금 들은 거 뭐였지 🔊',
  ],
  blank: [
    '메일 쓰다 막힘ㅠ 이 빈칸에 뭐 들어가요??',
    '문제집 답지를 잃어버렸어요…… 빈칸 정답 아시는 분',
    '빈칸채우기또틀릴것같음도와줘',
    '빈칸에 뭐 들어감?\nㄴ 투표로 골라주세요',
  ],
  spell: [
    '선배님ㅠ "{m}" 영어로 뭐였죠?? 답글로 알려주세요🙏',
    '"{m}" 스펠링 뭐였더라.. 답글 부탁드려요',
    '"{m}" 영어로 써줄 트친 구해요 (답글로!)',
    '받아쓰기 시간 ✍️ "{m}"',
  ],
}

const WRONG = ['아깝다ㅠㅠ', '거의 맞았는데!', '괜찮아요 다음엔 맞힐 거예요 🫶', '헷갈릴 만했어요ㅠ', '앗 이건 다시 보기!']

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
  onDone: (correct: boolean) => void
}

export function MentionQuiz({ q, post, autoSpeak, rate, combo, when, onDone }: Props) {
  const p = personaFor(q.id + '#q' + q.type)
  const [picked, setPicked] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<boolean | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const meaning = plainMeaning(q.word.meaning)
  const correctIdx = q.options.indexOf(q.answer)
  const pcts = useMemo(() => fakePoll(q.id, Math.max(q.options.length, 2), correctIdx), [q.id, q.options.length, correctIdx])
  const votes = fakeVotes(q.id)
  const hoursLeft = (hash(q.id + '#left') % 23) + 1 // X 투표처럼 '남은 시간' (문제마다 1~23시간)
  const text = pick(T[q.type], q.id).replace('{w}', q.word.word).replace('{m}', meaning)

  // Day 퀴즈·복습은 그 단어 Day의 발음 묶음을 받아 둔다 (같은 Day 문제가 이어서 나오므로)
  useEffect(() => loadDayAudio(q.word.day), [q.word.day])
  useEffect(() => {
    if (q.type === 'listen' || (autoSpeak && q.type === 'meaning')) {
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
  const vote = (i: number) => {
    if (result !== null) return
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

        {q.type !== 'spell' && (
          <div className="poll">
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
          {q.type === 'spell' ? '답글로 정답을 알려 주세요' : `${xnum(votes)}표 · ${result === null ? `${hoursLeft}시간 남음` : '최종 결과'}`}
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
              {pick(WRONG, q.id)} <b>{q.word.word}</b> = <b>{meaning}</b>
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
