// 진도 동기화(클라이언트 src/lib/sync.ts ↔ 서버 api/sync.ts) 통합 테스트.
// Redis는 메모리, 로그인 토큰 검증(jose)은 가짜로 바꾸고, fetch는 서버 핸들러를 그대로 부른다.
// 실제로 났던 사고: ① 처음 로그인한 기기의 새 Day 1 진도가 계정 진도를 덮음 ② 로그아웃 후 다시 로그인하자 진도가 Day 1로 덮임
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// ── 가짜 Redis (api/sync.ts가 쓰는 get/set/del만) ──
const redisData = new Map<string, unknown>()
vi.mock('@upstash/redis', () => ({
  Redis: class {
    async get(k: string) {
      return redisData.has(k) ? structuredClone(redisData.get(k)) : null
    }
    async set(k: string, v: unknown) {
      redisData.set(k, structuredClone(v))
      return 'OK'
    }
    async del(k: string) {
      return redisData.delete(k) ? 1 : 0
    }
  },
}))

// ── 가짜 토큰 검증: 토큰 = JSON {sub, email, email_verified} ──
vi.mock('jose', () => ({
  createRemoteJWKSet: () => null,
  jwtVerify: async (token: string) => {
    const payload = JSON.parse(token)
    if (!payload.sub) throw new Error('bad token')
    return { payload }
  },
}))

// ── 로그인 계정 (firebase 없이) ──
let token: string | null = null
vi.mock('./account', () => ({ getIdToken: async () => token }))

// ── 가짜 알림 벨 (Firestore 대신): 울린 기록을 남기고, 테스트에서 직접 울릴 수 있게 ──
const bell = { rings: [] as { uid: string; t: number }[], onRing: null as ((t: number) => void) | null }
vi.mock('./notify', () => ({
  listenBell: async (_uid: string, cb: (t: number) => void) => void (bell.onRing = cb),
  ringBell: async (uid: string, t: number) => void bell.rings.push({ uid, t }),
  stopBell: () => void (bell.onRing = null),
}))

// ── 브라우저 흉내: localStorage · document · window ──
function installBrowser() {
  const ls = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => ls.get(k) ?? null,
    setItem: (k: string, v: string) => void ls.set(k, String(v)),
    removeItem: (k: string) => void ls.delete(k),
    clear: () => ls.clear(),
  })
  const noop = { addEventListener: () => {}, removeEventListener: () => {} }
  vi.stubGlobal('document', { ...noop, visibilityState: 'visible' })
  vi.stubGlobal('window', noop)
}

const putBodies: { allowShrink?: boolean; days: number }[] = []
/** 서버 응답 지연(ms). 실제처럼 느리면 '응답 오기 전에 저장' 같은 순서 문제가 드러난다 */
let latency = 0
async function loadApp() {
  vi.resetModules()
  vi.stubEnv('FIREBASE_PROJECT_ID', 'test-project')
  const server = await import('../../api/sync')
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit = {}) => {
    if (latency) await new Promise((r) => setTimeout(r, latency))
    const req = new Request('https://app.test/api/sync', { method: init.method ?? 'GET', headers: init.headers, body: init.body })
    if (req.method === 'PUT') {
      const b = JSON.parse(String(init.body))
      putBodies.push({ allowShrink: b.allowShrink, days: Object.keys(b.state.days).length })
      return server.PUT(req)
    }
    return server.GET(req)
  })
  const store = await import('./store')
  const sync = await import('./sync')
  const data = await import('./data')
  return { store, sync, data }
}

type App = Awaited<ReturnType<typeof loadApp>>

const login = (uid: string, email = `${uid}@test.com`, verified = true) => {
  token = JSON.stringify({ sub: uid, email, email_verified: verified })
}
const amount = (s: { days: object; cards: object }) => Object.keys(s.days).length + Object.keys(s.cards).length
const saved = (key: string) => redisData.get(key) as { updatedAt: number; state: { days: object; cards: object } } | undefined

/** Day 1을 끝까지(1~3회차 + 퀴즈 전부 정답) 한 진도를 만든다 */
function finishDay1(app: App) {
  const { store } = app
  store.startDay(1)
  for (let i = 0; i < 3; i++) store.advancePhase(1)
  let guard = 0
  while (store.getState().days[1].phase === 'quiz' && guard++ < 1000) {
    const id = store.getState().days[1].quiz!.queue[0]
    store.answerDayQuiz(1, id, true)
  }
  expect(store.getState().days[1].phase).toBe('done')
}

/** 비동기 작업(토큰·fetch·서버) 끝날 때까지 */
const settle = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms)
  for (let i = 0; i < 20; i++) await Promise.resolve()
  await vi.advanceTimersByTimeAsync(0)
}

/** 계정에 'Day 1 완료' 진도를 미리 넣어 둔다 (다른 기기에서 공부한 상태) */
async function seedAccount(uid: string) {
  const app = await loadApp()
  app.store.resetAll()
  finishDay1(app)
  const state = app.store.getState()
  redisData.set(`voca:user:fb:${uid}`, { updatedAt: Date.now() - 60_000, state })
  return amount(state)
}

beforeEach(() => {
  vi.useFakeTimers()
  redisData.clear()
  putBodies.length = 0
  latency = 0
  token = null
  installBrowser()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('진도 동기화', () => {
  it('처음 로그인한 기기: 서버를 확인하기 전에 생긴 새 진도가 계정 진도를 덮지 않는다', async () => {
    const accountAmount = await seedAccount('u1')
    installBrowser() // 새 기기 (빈 localStorage)
    const app = await loadApp()
    latency = 3000 // 서버가 느림: 응답 전에 기기에서 변경이 먼저 감지됨
    login('u1')
    app.sync.startSync('u1')
    app.store.startDay(1) // 서버 응답 전에 앱이 새 Day 1을 만들어 버림
    await settle(2000)
    await settle(5000)
    await settle(121_000)
    expect(amount(saved('voca:user:fb:u1')!.state)).toBe(accountAmount)
    expect(app.store.getState().days[1].phase).toBe('done') // 기기도 계정 진도를 받음
  })

  it('로그아웃 → 다시 로그인: 계정 진도가 그대로 돌아온다', async () => {
    const accountAmount = await seedAccount('u2')
    installBrowser()
    const app = await loadApp()
    login('u2')
    app.sync.startSync('u2')
    await settle(2000)
    expect(app.store.getState().days[1].phase).toBe('done')

    await app.sync.finishSync() // 로그아웃: 이 기기 진도는 지워짐
    token = null
    expect(Object.keys(app.store.getState().days).length).toBe(0)
    app.store.startDay(1) // 로그아웃 상태에서 새로 시작

    latency = 3000
    login('u2')
    app.sync.startSync('u2')
    app.store.toggleLike(1, app.data.wordsOfDay(1)[0].id) // 응답 전에 또 바뀜
    await settle(2000)
    await settle(5000)
    await settle(121_000)
    expect(app.store.getState().days[1].phase).toBe('done')
    expect(amount(saved('voca:user:fb:u2')!.state)).toBe(accountAmount)
  })

  it('계정이 비어 있으면 이 기기의 진도를 계정의 첫 진도로 올린다', async () => {
    const app = await loadApp()
    app.store.resetAll()
    finishDay1(app)
    login('u3')
    app.sync.startSync('u3')
    await settle(2000)
    expect(saved('voca:user:fb:u3')).toBeTruthy()
    expect(amount(saved('voca:user:fb:u3')!.state)).toBe(amount(app.store.getState()))
  })

  it('바뀐 진도는 2분 동안 모아서 한 번만 저장한다', async () => {
    const app = await loadApp()
    app.store.resetAll()
    app.store.startDay(1)
    login('u4')
    app.sync.startSync('u4')
    await settle(2000)
    const before = putBodies.length
    for (let i = 0; i < 5; i++) {
      app.store.toggleLike(1, app.data.wordsOfDay(1)[i].id)
      await settle(2000)
    }
    expect(putBodies.length).toBe(before) // 아직 안 올림
    await settle(30_000)
    expect(putBodies.length).toBe(before) // 30초가 지나도 아직 (2분 모으기)
    await settle(121_000)
    expect(putBodies.length).toBe(before + 1)
  })
})

describe('서버 안전장치', () => {
  it('학습량이 줄어드는 저장은 거절하고 서버 진도를 돌려준다 (409)', async () => {
    const accountAmount = await seedAccount('u5')
    const server = await import('../../api/sync')
    const res = await server.PUT(
      new Request('https://app.test/api/sync', {
        method: 'PUT',
        headers: { authorization: `Bearer ${JSON.stringify({ sub: 'u5', email: 'u5@test.com', email_verified: true })}` },
        body: JSON.stringify({ updatedAt: Date.now() + 1000, state: { v: 1, days: {}, cards: {} } }),
      }),
    )
    expect(res.status).toBe(409)
    expect(amount(saved('voca:user:fb:u5')!.state)).toBe(accountAmount)
  })

  it('진도 초기화는 계정 진도까지 비운다 (allowShrink)', async () => {
    await seedAccount('u6')
    installBrowser()
    const app = await loadApp()
    login('u6')
    app.sync.startSync('u6')
    await settle(2000)
    app.sync.allowShrink()
    app.store.resetAll()
    await settle(2000)
    await settle(121_000)
    expect(amount(saved('voca:user:fb:u6')!.state)).toBe(0)
    expect(putBodies.at(-1)?.allowShrink).toBe(true)
  })

  it('토큰이 없거나 이상하면 401', async () => {
    const server = await import('../../api/sync')
    expect((await server.GET(new Request('https://app.test/api/sync'))).status).toBe(401)
    expect((await server.GET(new Request('https://app.test/api/sync', { headers: { authorization: 'Bearer {}' } }))).status).toBe(401)
  })
})

describe('예전(Clerk) 계정 진도 이전', () => {
  it('인증된 이메일이면 처음 불러올 때 예전 진도를 붙이고 목록에서 지운다', async () => {
    const accountAmount = await seedAccount('tmp')
    redisData.set('voca:user:user_old1', redisData.get('voca:user:fb:tmp'))
    redisData.delete('voca:user:fb:tmp')
    redisData.set('voca:migrate:old1@test.com', 'user_old1')
    installBrowser()
    const app = await loadApp()
    latency = 3000
    login('n1', 'old1@test.com', true)
    app.sync.startSync('n1')
    app.store.startDay(1)
    await settle(2000)
    await settle(5000)
    await settle(121_000)
    expect(amount(saved('voca:user:fb:n1')!.state)).toBe(accountAmount)
    expect(app.store.getState().days[1].phase).toBe('done')
    expect(redisData.has('voca:migrate:old1@test.com')).toBe(false)
  })

  it('이메일 인증이 안 된 계정에는 옮기지 않는다', async () => {
    await seedAccount('tmp')
    redisData.set('voca:user:user_old2', redisData.get('voca:user:fb:tmp'))
    redisData.set('voca:migrate:old2@test.com', 'user_old2')
    const server = await import('../../api/sync')
    const res = await server.GET(
      new Request('https://app.test/api/sync', { headers: { authorization: `Bearer ${JSON.stringify({ sub: 'n2', email: 'old2@test.com', email_verified: false })}` } }),
    )
    expect(res.status).toBe(404)
    expect(redisData.has('voca:migrate:old2@test.com')).toBe(true)
  })
})

describe('시연 모드와 동기화', () => {
  it('시연 중에는 계정에 올리지도 받지도 않고, 끄면 진짜 진도로 이어간다', async () => {
    const accountAmount = await seedAccount('u9')
    installBrowser()
    const app = await loadApp()
    login('u9')
    app.sync.startSync('u9')
    await settle(2000)
    const real = app.store.getState()
    expect(amount(real)).toBe(accountAmount)
    const { demoState } = await import('./demo')
    await app.sync.flushBeforeDemo()
    app.store.enterDemo(demoState(12, 'quiz'))
    putBodies.length = 0
    app.store.advancePhase(12)
    await settle(2000)
    await settle(121_000)
    await app.sync.flushBeforeDemo()
    expect(putBodies.length).toBe(0)
    expect(amount(saved('voca:user:fb:u9')!.state)).toBe(accountAmount)
    expect(app.store.getState().days[12]).toBeDefined() // 서버 진도로 덮이지 않음
    app.store.exitDemo()
    expect(JSON.stringify(app.store.getState())).toBe(JSON.stringify(real))
    await settle(2000)
    await settle(121_000)
    expect(amount(saved('voca:user:fb:u9')!.state)).toBe(accountAmount)
  })
})

describe('보고 있는 화면에 다른 기기 진도 반영 (알림 벨)', () => {
  it('다른 기기가 저장하고 벨을 울리면 화면을 켜 둔 기기가 바로 받는다', async () => {
    installBrowser()
    const app = await loadApp()
    app.store.resetAll()
    login('u7')
    app.sync.startSync('u7')
    await settle(2000)
    expect(bell.onRing).toBeTruthy()
    expect(app.store.getState().days[1]).toBeUndefined()
    // 다른 기기(폰)가 Day 1을 끝내고 올린 뒤 벨을 울림
    const phone = structuredClone(app.store.getState())
    phone.days[1] = { phase: 'done', liked: [], marked: [], startedOn: '2026-12-18', doneOn: '2026-12-18' }
    const t = Date.now() + 1000
    redisData.set('voca:user:fb:u7', { updatedAt: t, state: phone })
    bell.onRing!(t)
    await settle(0)
    expect(app.store.getState().days[1]?.phase).toBe('done')
  })

  it('내가 저장하면 벨을 울리고, 내 벨 소리에는 다시 받지 않는다', async () => {
    installBrowser()
    const app = await loadApp()
    app.store.resetAll()
    login('u8')
    app.sync.startSync('u8')
    await settle(2000)
    bell.rings.length = 0
    app.store.startDay(1)
    await settle(2000)
    await settle(121_000)
    expect(bell.rings.length).toBe(1)
    expect(bell.rings[0].uid).toBe('u8')
    const puts = putBodies.length
    bell.onRing!(bell.rings[0].t) // 내 벨 소리
    await settle(0)
    expect(putBodies.length).toBe(puts)
    expect(app.store.getState().days[1]?.phase).toBe('p1')
  })

  it('벨이 막혀도 화면을 켜 두면 5분 안에 받는다 (예비)', async () => {
    installBrowser()
    const app = await loadApp()
    app.store.resetAll()
    login('u6')
    app.sync.startSync('u6')
    await settle(2000)
    const phone = structuredClone(app.store.getState())
    phone.days[1] = { phase: 'done', liked: [], marked: [], startedOn: '2026-12-18', doneOn: '2026-12-18' }
    redisData.set('voca:user:fb:u6', { updatedAt: Date.now() + 1000, state: phone })
    await settle(5 * 60_000 + 1000)
    expect(app.store.getState().days[1]?.phase).toBe('done')
  })
})
