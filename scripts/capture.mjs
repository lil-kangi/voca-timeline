// 홍보/문서용 고해상도 캡처 (아이폰 390x844 @3x = 1170x2532)
// 사용법: 개발 서버(npm run dev -- --port 5199) 켠 뒤  node scripts/capture.mjs [출력폴더]
import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE ?? 'http://localhost:5199'
const OUT = process.argv[2] ?? 'promo'
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const data = JSON.parse(fs.readFileSync('src/data/words.json', 'utf8'))
fs.mkdirSync(OUT, { recursive: true })

const pad = (n) => String(n).padStart(2, '0')
const d0 = new Date()
const T = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`
const add = (s, n) => {
  const [y, m, d] = s.split('-').map(Number)
  const x = new Date(y, m - 1, d + n)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
const ids = (day) => data.words.filter((w) => w.day === day).map((w) => w.id)
const short = (w) => w.meaning.replace(/(^|\/\s*)(v|n|a|ad|adv|phr|prep|conj)\.\s*/g, '$1').trim().split(' / ')[0]
const base = () => ({
  v: 1, cards: {}, bookmarks: {}, memos: {}, days: {}, streak: { count: 12, last: add(T, -1), best: 15 }, xp: 4380,
  log: {}, wrong: [], boss: { best: 17 }, settings: { autoSpeak: false, rate: 0.95, dateOffset: 0, theme: 'dark' },
})
function rich(s) {
  for (let day = 1; day <= 12; day++) {
    const dd = add(T, day - 13)
    s.days[day] = { phase: 'done', liked: [], marked: [], startedOn: dd, doneOn: dd, quiz: { queue: [], total: 100, graded: {}, attempts: {}, correct: 88, combo: 0, maxCombo: 23 } }
    ids(day).forEach((id, i) => {
      const st = day < 5 ? 4 + (i % 3) : day < 10 ? 2 + (i % 3) : 1 + (i % 2)
      s.cards[id] = { stage: st, due: add(T, 1 + (i % 9)), lapses: i % 37 === 0 ? 3 : 0, reps: 3, learnedOn: dd, last: dd }
    })
  }
  for (let i = 13; i >= 1; i--) s.log[add(T, -i)] = { rev: 60 + ((i * 37) % 140), ok: 50, nw: i <= 12 ? 102 : 0 }
  ;['d01-c11', 'd01-c12', 'd02-c05', 'd03-c20', 'd05-e10', 'd07-c33'].forEach((id) => (s.bookmarks[id] = true))
  return s
}
const d1 = ids(1)
function seed(kind) {
  let s = base()
  let qtype = null
  if (kind === 'p1') { s.days[1] = { phase: 'p1', liked: [], marked: [], startedOn: T }; s.streak = { count: 0, best: 0 } }
  if (kind === 'p2') s.days[1] = { phase: 'p2', liked: d1.filter((_, i) => i % 3 === 0), marked: ['d01-c12', 'd01-c11'], startedOn: T }
  if (kind === 'quiz' || kind === 'spell') {
    const first = kind === 'spell' ? 'd01-c12' : 'd01-c07'
    const q = [first, ...d1.filter((x) => x !== first)]
    s.days[1] = { phase: 'quiz', liked: kind === 'spell' ? ['d01-c12'] : [], marked: [], startedOn: T,
      quiz: { queue: q, total: 101, graded: Object.fromEntries(d1.slice(60, 96).map((x, i) => [x, i % 6 !== 0])), attempts: {}, correct: 30, combo: 8, maxCombo: 12 } }
    qtype = kind === 'spell' ? 'spell' : 'meaning'
  }
  if (kind === 'review') {
    s = rich(s); s.days[13] = { phase: 'p2', liked: [], marked: [], startedOn: T }
    ids(3).forEach((id) => { s.cards[id].due = T; s.cards[id].last = add(T, -3) })
    qtype = 'listen'
  }
  if (kind === 'boss') {
    s = rich(s); s.days[13] = { phase: 'p2', liked: [], marked: [], startedOn: T }
    const pool = [...ids(10), ...ids(11), ...ids(12)]
    for (let i = 0; i < 23; i++) s.wrong.push({ d: add(T, -(i % 5)), id: pool[(i * 7) % pool.length] })
  }
  if (kind === 'done') { s = rich(s); s.days[12].doneOn = T; s.streak = { count: 12, last: T, best: 15 } }
  if (kind === 'rich') { s = rich(s); s.days[13] = { phase: 'p2', liked: [], marked: [], startedOn: T } }
  return { s, qtype }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--lang=ko-KR', '--hide-scrollbars'] })

async function scene(name, kind, act) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  const { s, qtype } = seed(kind)
  // 앱이 아닌 정적 파일에서 저장소를 채운 뒤 앱을 연다 (앱이 닫힐 때 덮어쓰는 것 방지)
  await page.goto(`${BASE}/icon.svg`)
  await page.evaluate((st, qt) => {
    localStorage.clear()
    localStorage.setItem('voca-timeline-v1', JSON.stringify(st))
    if (qt) localStorage.setItem('dev-qtype', qt)
    // 로그인 안내 시트가 캡처를 가리지 않게 '이미 물어봄'으로 표시
    localStorage.setItem('voca-timeline-login-asked-v2', JSON.stringify(Array.from({ length: 30 }, (_, i) => ['act', 'r1', 'done'].map((k) => `${i + 1}-${k}`)).flat()))
  }, s, qtype)
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle2' })
  await sleep(700)
  if (act) await act(page)
  await page.mouse.move(-10, -10)
  await sleep(500)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file })
  console.log('saved', file)
  await page.close()
}

const clickText = (page, sel, text) => page.evaluate((sel, text) => {
  const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(text))
  el?.click()
  return !!el
}, sel, text)
const navTo = (page, i) => page.evaluate((i) => document.querySelectorAll('.nav button')[i].click(), i)

await scene('01-탐라1회차', 'p1')
await scene('02-탐라2회차-번역보기', 'p2', async (p) => {
  await p.evaluate(() => document.querySelectorAll('.trlink')[1]?.click())
  await sleep(300)
})
await scene('03-단어누르면-뜻', 'p1', async (p) => {
  await p.evaluate(() => document.querySelectorAll('.tx .w')[1]?.click())
  await sleep(400)
})
await scene('04-멘션퀴즈-투표', 'quiz', async (p) => {
  const w = data.words.find((x) => x.id === 'd01-c07')
  await p.evaluate((ans) => {
    const opts = [...document.querySelectorAll('.po')]
    opts.find((o) => o.textContent !== ans)?.click()
  }, short(w))
  await sleep(900)
})
await scene('05-철자퀴즈-답글', 'spell', async (p) => {
  await p.type('.composer input', 'scatter')
  await sleep(200)
})
await scene('06-알림-복습멘션', 'review', async (p) => {
  await navTo(p, 2)
  await sleep(1200)
})
await scene('07-주간보스전', 'boss', async (p) => {
  await p.evaluate(() => document.querySelector('.space')?.click())
  await sleep(400)
  await p.evaluate(() => document.querySelector('.btn.blue')?.click())
  await sleep(500)
  for (let k = 0; k < 6; k++) {
    const word = await p.evaluate(() => document.querySelector('.detail .big b')?.textContent)
    const w = data.words.find((x) => x.word === word)
    await p.evaluate((ans) => {
      const opts = [...document.querySelectorAll('.po')]
      ;(opts.find((o) => o.textContent === ans) ?? opts[0]).click()
    }, w ? short(w) : '')
    await sleep(500)
  }
  await sleep(300)
})
await scene('08-오늘끝-트렌드', 'done')
await scene('09-프로필', 'rich', async (p) => {
  await navTo(p, 4)
  await sleep(600)
})
await scene('09b-프로필-아래', 'rich', async (p) => {
  await navTo(p, 4)
  await sleep(600)
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await sleep(400)
})
await scene('10-북마크', 'rich', async (p) => {
  await navTo(p, 3)
  await sleep(800)
})

await browser.close()
void clickText
