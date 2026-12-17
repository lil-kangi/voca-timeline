import { memo, useEffect, useRef, useState } from 'react'
import { plainMeaning, type Post, type Word } from '../lib/data'
import { fakeMeta, personaFor, TOEIC_BOT, xnum } from '../lib/personas'
import { speakSentence, speakWord, warmWhenNear } from '../lib/tts'
import { openWord } from '../lib/wordSheet'
import { Icon } from './icons'
import { Avatar, Bold, NameLine, Rich } from './ui'

type Props = {
  word: Word
  post?: Post
  hide?: boolean // 2·3회차: 번역(뜻) 가리기
  liked?: boolean
  marked?: boolean
  onLike?: () => void
  onMark?: () => void
  rate?: number
  context?: string // 위쪽 회색 한 줄 (예: "Day 1에서")
}

/** 한 줄 팁 (데이터: '헷갈림: …' / '짝꿍: …' / '품사: …'). 종류마다 이모지 + 이름을 붙인다 */
function tipText(tip: string) {
  const body = tip.slice(tip.indexOf(':') + 1).trim()
  const label = tip.startsWith('헷갈림') ? '⚠️ 헷갈림 주의' : tip.startsWith('짝꿍') ? '🔗 짝꿍 표현' : '🔁 품사 변신'
  return `${label} · ${body}`
}

/** 단어 하나 = X 게시물 하나. 본문(트친 트윗) + 토익기출봇 인용 + 번역 */
export const Tweet = memo(function Tweet({ word, post, hide, liked, marked, onLike, onMark, rate, context }: Props) {
  const p = personaFor(word.id, post?.p)
  const meta = fakeMeta(word.id)
  const [showTr, setShowTr] = useState(false)
  const translated = !hide || showTr
  const example = post && post.en && post.en !== `**${word.word}**` ? post : undefined
  const ref = useRef<HTMLElement>(null)
  useEffect(() => warmWhenNear(ref.current, [example ? `s/${word.id}` : `w/${word.id}`]), [word.id, example])
  return (
    <article ref={ref} data-id={word.id}>
      {context && (
        <div className="ctx">
          <span className="ci">
            <Icon name={context.includes('저장') ? 'bookmark' : 'repost'} size={16} strokeWidth={2} />
          </span>
          {context}
        </div>
      )}
      <div className="post">
        <Avatar p={p} />
        <div className="bd">
          <NameLine p={p} time={meta.time} />
          <div className="tx">{post ? <Rich text={post.tw} onWord={() => openWord(word.id)} /> : <span className="hn">…</span>}</div>

          <div
            className="qt"
            onClick={() => hide && setShowTr((v) => !v)}
            role={hide ? 'button' : undefined}
            tabIndex={hide ? 0 : undefined}
            aria-expanded={hide ? translated : undefined}
            onKeyDown={(e) => {
              if (hide && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                setShowTr((v) => !v)
              }
            }}
          >
            <div className="ph">
              <Avatar p={TOEIC_BOT} small />
              <span className="nm">{TOEIC_BOT.name}</span>
              <span className="hn">@{TOEIC_BOT.handle}</span>
            </div>
            <div className="tx">
              <b>{word.word}</b>
              {example && (
                <>
                  {'\n'}
                  <Bold text={example.en} />
                </>
              )}
            </div>
            {translated ? (
              <div className="tr-box fadein">
                <div className="mean">{plainMeaning(word.meaning)}</div>
                {example && (
                  <div className="ko">
                    <Bold text={example.ko} />
                  </div>
                )}
                {post?.tip && <div className="cf">{tipText(post.tip)}</div>}
              </div>
            ) : (
              <span className="trlink">번역 보기</span>
            )}
          </div>
          {translated && (
            <div className="trd">
              <Icon name="globe" size={14} /> 영어에서 번역됨
              {hide && (
                <a
                  onClick={(e) => {
                    e.preventDefault()
                    setShowTr(false)
                  }}
                  href="#"
                  style={{ marginLeft: 4 }}
                >
                  · 원문 보기
                </a>
              )}
            </div>
          )}

          <div className="acts">
            <span className="act reply">
              <span className="ib">
                <Icon name="reply" />
              </span>
              <span className="n">{meta.reply || ''}</span>
            </span>
            <span className="act rt">
              <span className="ib">
                <Icon name="repost" />
              </span>
              <span className="n">{xnum(meta.rt)}</span>
            </span>
            <button className={`act like ${liked ? 'on' : ''}`} onClick={onLike} aria-pressed={liked} aria-label="외웠어요">
              <span className="ib">
                <Icon name="heart" fill={liked} />
              </span>
              <span className="n">{xnum(meta.likes + (liked ? 1 : 0))}</span>
            </button>
            <span className="act view">
              <span className="ib">
                <Icon name="views" />
              </span>
              <span className="n">{xnum(meta.views)}</span>
            </span>
            <span className="act grp">
              <button className={`act mark ${marked ? 'on' : ''}`} onClick={onMark} aria-pressed={marked} aria-label="헷갈려요 북마크">
                <span className="ib">
                  <Icon name="bookmark" fill={marked} />
                </span>
              </button>
              <button className="act spk" onClick={() => (example ? speakSentence(word.id, example.en, rate) : speakWord(word, rate))} aria-label="발음 듣기">
                <span className="ib">
                  <Icon name="speaker" />
                </span>
              </button>
            </span>
          </div>
        </div>
      </div>
    </article>
  )
})
