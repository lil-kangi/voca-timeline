import { useState } from 'react'
import { dayInfo, wordsOfDay } from '../lib/data'
import { toggleBookmark, useStore } from '../lib/store'
import { usePosts } from '../lib/usePosts'
import { Feed } from './Feed'
import { BackBar, Tabs } from './ui'

/** 끝낸 Day 다시 보기 (번역 보이기/가리기) */
export function DayView({ day, onBack }: { day: number; onBack: () => void }) {
  const info = dayInfo(day)
  const getPost = usePosts([day])
  const bookmarks = useStore((s) => s.bookmarks)
  const rate = useStore((s) => s.settings.rate)
  const [mode, setMode] = useState<'open' | 'hide'>('hide')
  const ids = wordsOfDay(day).map((w) => w.id)
  const marked = ids.filter((id) => bookmarks[id])
  return (
    <>
      <BackBar title={`Day ${day}`} sub={`${info.title} · ${ids.length}개`} onBack={onBack}>
        <Tabs
          items={[
            { key: 'hide', label: '뜻 가리고 보기' },
            { key: 'open', label: '뜻 보면서 보기' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </BackBar>
      <Feed key={mode} ids={ids} getPost={getPost} hide={mode === 'hide'} liked={[]} marked={marked} onLike={() => {}} onMark={toggleBookmark} rate={rate} />
    </>
  )
}
