import { useRef, useState, type ReactNode } from 'react'
import { exitDemo, exportJson, importJson, isDemo, resetAll, setDemoState, setSettings, shiftDate, today, useStore } from '../lib/store'
import { LAST_DAY } from '../lib/data'
import { demoState, useIsAdmin, type DemoStage } from '../lib/demo'
import { allowShrink, finishSync, flushBeforeDemo, useSync } from '../lib/sync'
import { resendVerification, signOut as accountSignOut, useAccount } from '../lib/account'
import { toast } from '../lib/toast'
import { speak } from '../lib/tts'
import { Icon, type IconName } from './icons'
import { BackBar } from './ui'

// X '설정' 화면 구조: 첫 화면은 [아이콘 · 제목 · 설명 · >] 목록, 누르면 항목별 하위 화면.
// 하위 화면은 X처럼 설명 붙은 행, 오른쪽 스위치/라디오, 위험한 동작은 맨 아래 빨간 글자.

const DEV = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev')

type Page = 'main' | 'account' | 'display' | 'speech' | 'data' | 'install' | 'demo'

/** 시연 모드에서 이동할 화면 */
export type DemoDest = 'home' | 'noti' | 'weak' | 'boss' | 'me'

export function Settings({ onBack, onSignedOut, onDemoGo }: { onBack: () => void; onSignedOut: () => void; onDemoGo: (d: DemoDest) => void }) {
  const [page, setPage] = useState<Page>('main')
  const { email } = useAccount()
  const admin = useIsAdmin()
  const demoOn = useStore(() => isDemo())
  const back = () => {
    if (page === 'main') onBack()
    else setPage('main')
    window.scrollTo(0, 0)
  }
  const open = (p: Page) => {
    setPage(p)
    window.scrollTo(0, 0)
  }

  if (page === 'account') return <AccountPage onBack={back} onSignedOut={onSignedOut} />
  if (page === 'display') return <DisplayPage onBack={back} />
  if (page === 'speech') return <SpeechPage onBack={back} />
  if (page === 'data') return <DataPage onBack={back} />
  if (page === 'install') return <InstallPage onBack={back} />
  if (page === 'demo') return <DemoPage onBack={back} onGo={onDemoGo} />

  return (
    <>
      <BackBar title="설정" sub={email || undefined} onBack={back} />
      <div className="set-list">
        <MenuRow icon="user" title="계정" desc={email !== undefined ? '로그인 정보와 진도 저장 상태를 확인하거나 로그아웃해요.' : '로그인하면 진도가 계정에 저장돼서 다른 기기에서도 이어져요.'} onClick={() => open('account')} />
        <MenuRow icon="contrast" title="화면 표시" desc="다크 모드를 켜거나 끄고, 기기 설정을 따를지 정해요." onClick={() => open('display')} />
        <MenuRow icon="speaker" title="발음" desc="퀴즈 자동 발음과 발음 속도를 정해요." onClick={() => open('speech')} />
        <MenuRow icon="archive" title="진도 관리" desc="진도를 파일로 내보내거나 불러오고, 초기화해요." onClick={() => open('data')} />
        <MenuRow icon="phone" title="홈 화면에 설치" desc="앱처럼 홈 화면에서 바로 열 수 있게 설치해요." onClick={() => open('install')} />
        {(admin || demoOn) && (
          <MenuRow
            icon="play"
            title="시연 모드"
            desc={demoOn ? '시연 중이에요. 진짜 진도는 따로 보관돼 있어요.' : '진도와 상관없이 원하는 Day·회차·퀴즈 화면으로 바로 가요. 시연 계정에만 보여요.'}
            onClick={() => open('demo')}
          />
        )}
      </div>
      {DEV && <DevDate />}
    </>
  )
}

function MenuRow({ icon, title, desc, onClick }: { icon: IconName; title: string; desc: string; onClick: () => void }) {
  return (
    <button className="set-row" onClick={onClick}>
      <span className="set-ic">
        <Icon name={icon} size={20} />
      </span>
      <span className="set-txt">
        <span className="set-t">{title}</span>
        <span className="set-d">{desc}</span>
      </span>
      <span className="set-chev">
        <Icon name="chevron" size={18} />
      </span>
    </button>
  )
}

/** 하위 화면의 한 행: 제목·설명 + 오른쪽 (스위치·라디오·값) */
function Row({ title, desc, right, onClick, danger }: { title: ReactNode; desc?: ReactNode; right?: ReactNode; onClick?: () => void; danger?: boolean }) {
  const body = (
    <>
      <span className="set-txt">
        <span className={`set-t2 ${danger ? 'danger' : ''}`}>{title}</span>
        {desc && <span className="set-d">{desc}</span>}
      </span>
      {right}
    </>
  )
  return onClick ? (
    <button className="set-row sub" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="set-row sub">{body}</div>
  )
}

const Radio = ({ on }: { on: boolean }) => <span className={`set-radio ${on ? 'on' : ''}`} aria-hidden />
const Section = ({ children }: { children: ReactNode }) => <h3 className="set-sec">{children}</h3>

function AccountPage({ onBack, onSignedOut }: { onBack: () => void; onSignedOut: () => void }) {
  const { email, emailVerified, enabled } = useAccount()
  const sync = useSync()
  const signOut = async () => {
    if (!confirm('로그아웃할까요? 진도는 계정에 저장돼 있어서 다시 로그인하면 돌아와요.')) return
    await finishSync()
    await accountSignOut()
    // X처럼 로그아웃하면 설정에 남지 않고 첫 화면(홈)으로
    onSignedOut()
  }
  return (
    <>
      <BackBar title="계정" sub={email || undefined} onBack={onBack} />
      {email === undefined ? (
        <p className="set-note">{enabled ? '로그인하지 않았어요. 진도는 이 기기에만 저장돼요. 프로필의 로그인 버튼으로 로그인할 수 있어요.' : '이 환경에서는 로그인을 쓸 수 없어요.'}</p>
      ) : (
        <>
          <Row title="이메일" desc={email} />
          <Row title="진도 저장" desc={sync.busy ? '저장 중…' : sync.error ? '서버에 연결하지 못했어요. 인터넷이 연결되면 다시 저장해요.' : sync.syncedAt ? '계정에 저장됨' : '확인 중…'} />
          {!emailVerified && (
            <Row
              title="이메일 인증"
              desc="인증하면 예전 계정의 진도를 이어받을 수 있어요. 메일의 링크를 누른 뒤 앱으로 돌아오세요."
              onClick={() => resendVerification().then(() => toast('인증 메일을 보냈어요'), () => toast('잠시 뒤 다시 해 주세요.'))}
              right={<span className="set-val accent">메일 보내기</span>}
            />
          )}
          <div className="set-gap" />
          <button className="set-row sub" onClick={signOut}>
            <span className="set-t2 danger">로그아웃</span>
          </button>
        </>
      )}
    </>
  )
}

function DisplayPage({ onBack }: { onBack: () => void }) {
  const theme = useStore((s) => s.settings.theme)
  const opts = [
    ['light', '끄기'],
    ['dark', '켜기'],
    ['system', '기기 설정 사용', '기기의 다크 모드 설정에 맞춰 자동으로 바뀌어요.'],
  ] as const
  return (
    <>
      <BackBar title="화면 표시" onBack={onBack} />
      <Section>다크 모드</Section>
      {opts.map(([m, label, desc]) => (
        <Row key={m} title={label} desc={desc} onClick={() => setSettings({ theme: m })} right={<Radio on={theme === m} />} />
      ))}
    </>
  )
}

function SpeechPage({ onBack }: { onBack: () => void }) {
  const st = useStore((s) => s.settings)
  const rates = [
    [0.75, '느리게'],
    [0.95, '보통'],
    [1.15, '빠르게'],
  ] as const
  return (
    <>
      <BackBar title="발음" onBack={onBack} />
      <Row
        title="자동 발음"
        desc="퀴즈 문제가 나오면 단어를 읽어 줘요."
        onClick={() => setSettings({ autoSpeak: !st.autoSpeak })}
        right={<span className={`switch ${st.autoSpeak ? 'on' : ''}`} />}
      />
      <Section>발음 속도</Section>
      {rates.map(([r, label]) => (
        <Row
          key={r}
          title={label}
          onClick={() => {
            setSettings({ rate: r })
            speak('available', r, 'w/d03-c02')
          }}
          right={<Radio on={st.rate === r} />}
        />
      ))}
    </>
  )
}

function DataPage({ onBack }: { onBack: () => void }) {
  const t = useStore((s) => today(s))
  const fileRef = useRef<HTMLInputElement>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const { email } = useAccount()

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
      allowShrink()
      importJson(await f.text())
      toast('진도를 불러왔어요')
    } catch (e) {
      toast(e instanceof Error ? e.message : '불러오기 실패')
    }
  }
  return (
    <>
      <BackBar title="진도 관리" onBack={onBack} />
      <Row title="진도 내보내기" desc="지금까지의 진도를 파일로 저장해요. PC와 폰 사이에 옮길 때 써요." onClick={doExport} right={<ChevronRight />} />
      <Row title="진도 가져오기" desc="내보낸 파일을 불러와요. 이 기기의 진도를 파일 내용으로 덮어써요." onClick={() => fileRef.current?.click()} right={<ChevronRight />} />
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = '' // 같은 파일을 다시 골라도 동작하게
          if (f) doImport(f)
        }}
      />
      {/* 지우는 기능은 맨 아래에 떨어뜨리고, 다음 화면에서 한 번 더 확인한다 */}
      <div className="set-gap" />
      <Row title="진도 초기화" desc="모든 기록을 지워요. 다음 화면에서 한 번 더 확인해요." danger onClick={() => setResetOpen(true)} />
      {resetOpen && <ResetSheet signedIn={email !== undefined} onClose={() => setResetOpen(false)} />}
    </>
  )
}

function InstallPage({ onBack }: { onBack: () => void }) {
  return (
    <>
      <BackBar title="홈 화면에 설치" onBack={onBack} />
      <Row title="아이폰" desc="Safari에서 열고 아래 공유 버튼 → '홈 화면에 추가'를 눌러요." />
      <Row title="안드로이드" desc="크롬에서 열고 오른쪽 위 메뉴 → '앱 설치' 또는 '홈 화면에 추가'를 눌러요." />
      <Row title="PC" desc="크롬 주소창 오른쪽의 설치 아이콘을 눌러요." />
    </>
  )
}

const STAGES: { stage: DemoStage; title: string; desc: string }[] = [
  { stage: 'p1', title: '1회차 탐라', desc: '뜻이 보이는 첫 번째 탐라' },
  { stage: 'p2', title: '2회차 탐라', desc: '뜻이 가려진 탐라 (1회차에서 ♥·북마크한 상태)' },
  { stage: 'p3', title: '3회차 탐라', desc: '북마크한 헷갈리는 단어 8개만' },
  { stage: 'quiz', title: '멘션 퀴즈', desc: '트친 멘션에 답하는 오늘의 퀴즈' },
  { stage: 'done', title: 'Day 완료 화면', desc: '퀴즈를 끝낸 뒤 나오는 트렌드 화면' },
]
const EXTRAS: { dest: DemoDest; title: string; desc: string }[] = [
  { dest: 'noti', title: '복습 멘션', desc: '알림 탭: 망각 곡선에 맞춰 다시 묻는 퀴즈 12개' },
  { dest: 'weak', title: '약점 단어', desc: '알림 탭: 3번 이상 틀린 단어 4개' },
  { dest: 'boss', title: '주간 보스전', desc: '이번 주 틀린 단어 8개로 60초 타임어택' },
  { dest: 'me', title: '프로필', desc: '30 Day 지도와 학습 기록이 채워진 모습' },
]

let lastDemoDay = 3

function DemoPage({ onBack, onGo }: { onBack: () => void; onGo: (d: DemoDest) => void }) {
  const on = useStore(() => isDemo())
  const [day, setDayRaw] = useState(lastDemoDay)
  const setDay = (f: (d: number) => number) =>
    setDayRaw((d) => {
      lastDemoDay = f(d)
      return lastDemoDay
    })
  const enter = async (d: number, stage: DemoStage) => {
    if (!isDemo()) await flushBeforeDemo()
    setDemoState(demoState(d, stage))
  }
  const go = async (stage: DemoStage, dest: DemoDest) => {
    // 복습·보스전은 지난 Day 기록이 있어야 보여서 최소 Day 3으로
    await enter(dest === 'home' ? day : Math.max(day, 3), stage)
    onGo(dest)
  }
  return (
    <>
      <BackBar title="시연 모드" onBack={onBack} />
      <Row
        title="시연 모드"
        desc={on ? '시연용 진도로 보는 중이에요. 끄면 원래 진도로 돌아와요.' : '켜면 진짜 진도는 그대로 보관하고 시연용 진도로 바꿔요. 시연 중에는 계정에 저장하지 않아요.'}
        onClick={async () => {
          if (on) {
            exitDemo()
            toast('원래 진도로 돌아왔어요')
          } else {
            await enter(day, 'p1')
            toast('시연 모드를 켰어요')
          }
        }}
        right={<span className={`switch ${on ? 'on' : ''}`} />}
      />
      <Section>Day</Section>
      <Row
        title={`Day ${day}`}
        desc={day > 1 ? `Day 1~${day - 1}은 끝낸 상태로 시작해요.` : '처음 시작하는 상태예요.'}
        right={
          <div className="seg">
            <button onClick={() => setDay((d) => Math.max(1, d - 1))} aria-label="이전 Day">
              −
            </button>
            <button onClick={() => setDay((d) => Math.min(LAST_DAY, d + 1))} aria-label="다음 Day">
              +
            </button>
          </div>
        }
      />
      <Section>바로 가기</Section>
      {STAGES.map((x) => (
        <Row key={x.stage} title={x.title} desc={x.desc} onClick={() => go(x.stage, 'home')} right={<ChevronRight />} />
      ))}
      {EXTRAS.map((x) => (
        <Row key={x.dest} title={x.title} desc={x.desc} onClick={() => go('p1', x.dest)} right={<ChevronRight />} />
      ))}
      <Row title="30 Day 완주" desc="모든 Day를 끝낸 화면" onClick={() => go('all', 'home')} right={<ChevronRight />} />
      {on && (
        <>
          <div className="set-gap" />
          <Row
            title="시연 끝내기"
            desc="시연용 진도를 지우고 원래 진도로 돌아가요."
            danger
            onClick={() => {
              exitDemo()
              toast('원래 진도로 돌아왔어요')
              onGo('home')
            }}
          />
        </>
      )}
    </>
  )
}

const ChevronRight = () => (
  <span className="set-chev">
    <Icon name="chevron" size={18} />
  </span>
)

function DevDate() {
  const t = useStore((s) => today(s))
  return (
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
  )
}

/** 진도 초기화 확인: '초기화'를 직접 입력해야 버튼이 켜진다 */
function ResetSheet({ signedIn, onClose }: { signedIn: boolean; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const ok = typed.trim() === '초기화'
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet login-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <h2 style={{ marginBottom: 12 }}>진도를 초기화할까요?</h2>
        <p className="reset-desc">
          Day 진행, 복습 카드, 북마크, 연속 기록이 모두 지워져요.
          {signedIn ? ' 계정에 저장된 진도도 함께 지워져서 다른 기기에서도 사라지고, 되돌릴 수 없어요.' : ' 되돌릴 수 없어요.'}
        </p>
        <div className="login-actions">
          <input className="login-input" placeholder="확인하려면 '초기화'라고 입력" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <button
            className="btn lg block danger"
            disabled={!ok}
            onClick={() => {
              allowShrink()
              resetAll()
              onClose()
              toast('초기화했어요')
            }}
          >
            진도 초기화
          </button>
          <button className="btn lg block line" onClick={onClose}>
            취소
          </button>
        </div>
      </div>
    </div>
  )
}
