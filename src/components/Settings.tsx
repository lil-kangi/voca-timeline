import { useRef } from 'react'
import { exportJson, importJson, resetAll, setSettings, shiftDate, today, useStore } from '../lib/store'
import { finishSync, useSync } from '../lib/sync'
import { resendVerification, signOut as accountSignOut, useAccount } from '../lib/account'
import { toast } from '../lib/toast'
import { speak } from '../lib/tts'
import { BackBar } from './ui'

const DEV = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev')

export function Settings({ onBack, onSignedOut }: { onBack: () => void; onSignedOut: () => void }) {
  const st = useStore((s) => s.settings)
  const t = useStore((s) => today(s))
  const fileRef = useRef<HTMLInputElement>(null)
  const sync = useSync()
  const { email, emailVerified } = useAccount()

  const signOut = async () => {
    if (!confirm('로그아웃할까요? 진도는 계정에 저장돼 있어서 다시 로그인하면 돌아와요.')) return
    await finishSync()
    await accountSignOut()
    // X처럼 로그아웃하면 설정에 남지 않고 첫 화면(홈)으로
    onSignedOut()
  }

  const doExport = () => {
    const blob = new Blob([exportJson()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `보카탐라-진도-${t}.json`
    const file = new File([blob], a.download, { type: 'application/json' })
    // 폰(특히 iPhone)은 공유 시트로 저장하는 게 안정적
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: '보카탐라 진도' }).catch(() => {})
    } else {
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    }
    toast('진도 파일을 저장했어요')
  }
  const doImport = async (f: File) => {
    if (!confirm('지금 이 기기의 진도를 파일 내용으로 덮어쓸까요?')) return
    try {
      importJson(await f.text())
      toast('진도를 불러왔어요')
    } catch (e) {
      toast(e instanceof Error ? e.message : '불러오기 실패')
    }
  }
  return (
    <>
      <BackBar title="설정" onBack={onBack} />
      <div className="field">
        <div>
          <div>화면 모드</div>
          <div className="s">X처럼 다크가 기본</div>
        </div>
        <div className="seg">
          {(['dark', 'light', 'system'] as const).map((m) => (
            <button key={m} className={st.theme === m ? 'on' : ''} onClick={() => setSettings({ theme: m })}>
              {m === 'dark' ? '다크' : m === 'light' ? '라이트' : '기기 설정'}
            </button>
          ))}
        </div>
      </div>
      <button className="field" style={{ width: '100%', textAlign: 'left' }} onClick={() => setSettings({ autoSpeak: !st.autoSpeak })}>
        <div>
          <div>자동 발음</div>
          <div className="s">퀴즈 문제가 나오면 단어를 읽어 줘요</div>
        </div>
        <span className={`switch ${st.autoSpeak ? 'on' : ''}`} />
      </button>
      <div className="field">
        <div>
          <div>발음 속도</div>
          <div className="s">{st.rate}배속</div>
        </div>
        <div className="seg">
          {[0.75, 0.95, 1.15].map((r) => (
            <button
              key={r}
              className={st.rate === r ? 'on' : ''}
              onClick={() => {
                setSettings({ rate: r })
                speak('available', r, 'w/d03-c02')
              }}
            >
              {r === 0.75 ? '느리게' : r === 0.95 ? '보통' : '빠르게'}
            </button>
          ))}
        </div>
      </div>
      {email !== undefined && (
        <div className="field">
          <div>
            <div>계정</div>
            <div className="s">{email}</div>
            {!emailVerified && (
              <button
                className="s"
                style={{ color: 'var(--accent)', padding: 0 }}
                onClick={() => resendVerification().then(() => toast('인증 메일을 보냈어요. 메일의 링크를 누른 뒤 앱으로 돌아오세요.'), () => toast('잠시 뒤 다시 해 주세요.'))}
              >
                이메일 인증하기
              </button>
            )}
          </div>
          <div className="s" style={{ flex: 'none' }}>{sync.busy ? '저장 중…' : sync.error ? '연결 안 됨' : sync.syncedAt ? '서버에 저장됨' : ''}</div>
        </div>
      )}
      <button className="field" style={{ width: '100%', textAlign: 'left' }} onClick={doExport}>
        <div>
          <div>진도 내보내기</div>
          <div className="s">PC ↔ 폰으로 옮길 때 파일로 저장</div>
        </div>
      </button>
      <button className="field" style={{ width: '100%', textAlign: 'left' }} onClick={() => fileRef.current?.click()}>
        <div>
          <div>진도 가져오기</div>
          <div className="s">내보낸 파일을 불러오면 지금 기기 진도를 덮어써요</div>
        </div>
      </button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = '' // 같은 파일을 다시 골라도 동작하게
          if (f) doImport(f)
        }} />
      <div className="field">
        <div>
          <div>폰 홈 화면에 설치</div>
          <div className="s">아이폰: Safari 공유 버튼 → 홈 화면에 추가 · 안드로이드: 크롬 메뉴 → 앱 설치</div>
        </div>
      </div>
      <button
        className="field"
        style={{ width: '100%', textAlign: 'left', color: 'var(--like)' }}
        onClick={() => {
          if (confirm('모든 진도를 지울까요? 되돌릴 수 없어요.')) {
            resetAll()
            toast('초기화했어요')
          }
        }}
      >
        진도 초기화
      </button>
      {email !== undefined && (
        <button className="field" style={{ width: '100%', textAlign: 'left', color: 'var(--like)' }} onClick={signOut}>
          로그아웃
        </button>
      )}
      {DEV && (
        <div className="field">
          <div>
            <div>개발용 날짜</div>
            <div className="s">오늘 = {t}</div>
          </div>
          <div className="seg">
            <button onClick={() => shiftDate(-1)}>-1일</button>
            <button onClick={() => shiftDate(1)}>+1일</button>
            <button onClick={() => shiftDate(7)}>+7일</button>
          </div>
        </div>
      )}
    </>
  )
}
