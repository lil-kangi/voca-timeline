import { useState } from 'react'
import { WORD } from '../lib/data'
import { leeches, setMemo, toggleBookmark, useStore } from '../lib/store'
import { usePosts } from '../lib/usePosts'
import { Tweet } from './Tweet'
import { Tabs, TopBar } from './ui'

export function Bookmarks({ onProfile }: { onProfile: () => void }) {
  const bookmarks = useStore((s) => s.bookmarks)
  const leechIds = useStore(leeches)
  const memos = useStore((s) => s.memos)
  const rate = useStore((s) => s.settings.rate)
  const [tab, setTab] = useState<'mark' | 'weak'>('mark')
  const marked = Object.keys(bookmarks)
  const ids = tab === 'mark' ? marked : leechIds
  const getPost = usePosts(ids.map((id) => WORD.get(id)!.day))
  return (
    <>
      <TopBar
        title={
          <>
            북마크<small>@me</small>
          </>
        }
        left={
          <button className="me" onClick={onProfile} aria-label="프로필">
            🐣
          </button>
        }
      >
        <Tabs
          items={[
            { key: 'mark', label: '헷갈려요', count: marked.length || undefined },
            { key: 'weak', label: '약점', count: leechIds.length || undefined },
          ]}
          value={tab}
          onChange={setTab}
        />
      </TopBar>
      {ids.length === 0 ? (
        <div className="empty">
          <h2>{tab === 'mark' ? '나중을 위해 저장하기' : '약점 단어 없음 💪'}</h2>
          <p>{tab === 'mark' ? '헷갈리는 단어는 게시물의 북마크 버튼을 눌러 여기 모아 두세요.' : '3번 넘게 틀린 단어가 여기 자동으로 모여요.'}</p>
        </div>
      ) : (
        ids.map((id) => (
          <div key={id} className={tab === 'weak' ? 'weak-item' : undefined}>
            <Tweet word={WORD.get(id)!} post={getPost(id)} hide marked={!!bookmarks[id]} onMark={() => toggleBookmark(id)} rate={rate} context={`Day ${WORD.get(id)!.day} 단어 · 저장함`} />
            {tab === 'weak' && <MemoBox id={id} value={memos[id] ?? ''} />}
          </div>
        ))
      )}
    </>
  )
}

/** 약점 단어 연상 메모: 글이 길면 줄이 늘어나 잘리지 않게, 칸을 벗어나면 저장 */
function MemoBox({ id, value }: { id: string; value: string }) {
  const fit = (el: HTMLTextAreaElement | null) => {
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }
  return (
    <div className="memo">
      <textarea
        ref={fit}
        rows={1}
        defaultValue={value}
        placeholder="연상 메모 (예: 프롭 = 받침대)"
        aria-label="연상 메모"
        onInput={(e) => fit(e.currentTarget)}
        onBlur={(e) => setMemo(id, e.target.value.trim())}
      />
    </div>
  )
}
