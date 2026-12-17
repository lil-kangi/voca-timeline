import { hash } from './rand'

export type Persona = { name: string; handle: string; emoji: string; bg: string; verified?: boolean }

const P = (name: string, handle: string, emoji: string, bg: string): Persona => ({ name, handle, emoji, bg })

/** 실제 트위터 닉네임 느낌: 직업보다 상태/자조/이모지 (어떤 트윗에도 어울리게) */
const POOL: Persona[] = [
  P('퇴근하고싶다🫠', 'wanna_go_home', '🫠', '#e8eaf6'),
  P('커피수혈중☕', 'coffee_iv', '☕', '#efe3d3'),
  P('월요병 말기 환자', 'monday_sick', '🤒', '#ffe3e3'),
  P('점심 뭐먹지🍱', 'lunch_what', '🍱', '#fff3c4'),
  P('토익900가즈아', 'toeic900_go', '🔥', '#ffe8cc'),
  P('자취 3년차 (냉장고 텅텅)', 'alone_3yrs', '🏠', '#e0f7fa'),
  P('알바생 (상태:졸림)', 'sleepy_parttime', '😪', '#f3e5f5'),
  P('야근요정✨', 'overtime_fairy', '🧚', '#ede7f6'),
  P('주말만 기다림', 'waiting_weekend', '🗓️', '#e8f5e9'),
  P('신입사원 생존기', 'newbie_survive', '🐣', '#fff8e1'),
  P('출근길 지옥철 탑승객', 'subway_hell', '🚇', '#e3f2fd'),
  P('통장 텅장', 'empty_wallet', '💸', '#f1f8e9'),
  P('고양이 집사🐈', 'cat_butler', '🐈', '#fce4ec'),
  P('운동 3일차 (포기 직전)', 'gym_day3', '🏋️', '#e0f2f1'),
  P('여행 가고싶다✈️', 'wanna_travel', '✈️', '#e1f5fe'),
  P('카페 단골 손님', 'cafe_regular', '🧋', '#dff3e4'),
  P('오늘도 갓생 도전중', 'godsaeng_try', '📝', '#e8f5e9'),
  P('새벽 4시 기상러🌅', 'early_bird4', '🌅', '#fff3e0'),
  P('떡볶이 없으면 못 살아', 'tteok_lover', '🌶️', '#ffebee'),
  P('취준생 (서류 광탈중)', 'job_seeker', '📄', '#eceff1'),
  P('식물 키우는 사람🌱', 'plant_parent', '🌱', '#e8f5e9'),
  P('주말 등산러⛰️', 'hike_weekend', '🥾', '#f1f8e9'),
  P('편의점 신상 리뷰어', 'cvs_review', '🍙', '#fffde7'),
  P('강아지 산책 담당🐕', 'dog_walker', '🐕', '#fff8e1'),
  P('넷플 정주행중', 'binge_watch', '🍿', '#fce4ec'),
  P('대학원생 (논문 쓰는 척)', 'grad_paper', '🎓', '#ede7f6'),
  P('야간 편의점 알바생', 'night_cvs', '🌙', '#e8eaf6'),
  P('홈카페 사장님☕', 'home_cafe', '🫖', '#efebe9'),
  P('러닝 크루 막내🏃', 'run_crew', '🏃', '#e0f7fa'),
  P('다이어리 꾸미는 사람✨', 'deco_diary', '✨', '#f3e5f5'),
  P('재수생 (수능 D-300)', 'retry_exam', '📚', '#e8eaf6'),
  P('공시생 (9급 준비중)', 'civil_exam', '📖', '#eceff1'),
  P('간호사 3교대', 'nurse_shift', '🩺', '#e0f7fa'),
  P('프리랜서 (마감 노예)', 'freelance_dl', '💻', '#ede7f6'),
  P('워홀 중 (시드니)', 'working_holiday', '🦘', '#fff3e0'),
  P('게임하다 새벽 3시', 'gamer_3am', '🎮', '#e3f2fd'),
  P('대학 새내기', 'freshman_26', '🎒', '#fffde7'),
  P('아이돌 덕질 5년차', 'fan_5yrs', '💜', '#f3e5f5'),
  P('동네 카페 사장님', 'shop_owner', '🧁', '#fff0e0'),
  P('배달 라이더', 'delivery_rider', '🛵', '#e8f5e9'),
  P('조카 바보 이모', 'aunt_fool', '👶', '#fce4ec'),
  P('베이킹 초보', 'baking_newbie', '🍪', '#fff8e1'),
  P('캠핑 다니는 사람⛺', 'camping_go', '⛺', '#f1f8e9'),
  P('자전거 출근러🚲', 'bike_commute', '🚲', '#e0f2f1'),
  P('중고거래 고수', 'used_market', '📦', '#efebe9'),
  P('이사 준비중', 'moving_soon', '🚚', '#e1f5fe'),
]

const BY_HANDLE = new Map(POOL.map((p) => [p.handle, p]))
export const PERSONAS = POOL

/** 멘트에 지정된 닉네임(handle)이 있으면 그 계정, 없으면 id로 고르게 배정 */
export function personaFor(id: string, handle?: string): Persona {
  return (handle && BY_HANDLE.get(handle)) || POOL[hash(id) % POOL.length]
}

export const BOT: Persona = { name: '보카봇', handle: 'vocabot', emoji: 'V', bg: '#1d9bf0', verified: true }
export const TOEIC_BOT: Persona = { name: '토익기출봇', handle: 'toeic_bot', emoji: 'T', bg: '#536471', verified: true }

/** X식 숫자 표기: 1.2천, 3.4만 */
export function xnum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '')}만`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}천`
  return String(n)
}

export function fakeMeta(id: string) {
  const h = hash(id + '#meta')
  const mins = (h % 58) + 1
  return {
    time: h % 4 === 0 ? `${(h % 11) + 1}시간` : `${mins}분`,
    reply: (h >>> 2) % 40,
    rt: (h >>> 3) % 300,
    likes: ((h >>> 7) % 3000) + 12,
    views: ((h >>> 4) % 90000) + 800,
  }
}

/** 투표 결과 % (정답이 다수가 되도록) */
export function fakePoll(id: string, n: number, correctIdx: number): number[] {
  const h = hash(id + '#poll')
  const correct = 52 + (h % 27)
  const rest = 100 - correct
  const w = Array.from({ length: n - 1 }, (_, i) => ((h >>> (i * 5)) % 9) + 1)
  const sum = w.reduce((a, b) => a + b, 0)
  const parts = w.map((x) => Math.floor((x / sum) * rest))
  parts[0] += rest - parts.reduce((a, b) => a + b, 0)
  const out: number[] = []
  let k = 0
  for (let i = 0; i < n; i++) out.push(i === correctIdx ? correct : parts[k++])
  return out
}

export function fakeVotes(id: string) {
  return (hash(id + '#votes') % 4000) + 300
}
