// 발음: public/audio/{w,s}/<단어 id>.mp3 (Kokoro af_heart, scripts/gen_audio.py로 생성)를 먼저 틀고,
// 파일이 없거나 재생이 안 되면 브라우저 음성으로 대신 읽는다.

let voice: SpeechSynthesisVoice | null = null

function pickVoice() {
  if (typeof speechSynthesis === 'undefined') return
  const vs = speechSynthesis.getVoices()
  voice =
    vs.find((v) => v.lang === 'en-US' && /Google|Samantha|Aria|Jenny|Natural/i.test(v.name)) ??
    vs.find((v) => v.lang === 'en-US') ??
    vs.find((v) => v.lang.startsWith('en')) ??
    null
}

if (typeof speechSynthesis !== 'undefined') {
  pickVoice()
  speechSynthesis.onvoiceschanged = pickVoice
}

export const ttsSupported = () => typeof speechSynthesis !== 'undefined' || typeof Audio !== 'undefined'

/** 녹음 파일은 보통 속도(0.95) 기준으로 만들었으므로 재생 배속은 rate / 0.95 */
const BASE_RATE = 0.95

/** 녹음을 다시 만들면 올린다 (파일은 1년 캐시라 주소를 바꿔야 새 파일을 받음) */
const AUDIO_VERSION = 2
const url = (clip: string) => `/audio/${clip}.mp3?v=${AUDIO_VERSION}`

// 오디오는 하나만 만들어 계속 재사용한다.
// 아이폰 사파리는 '사용자가 누른 순간'에 한 번 재생된 오디오만 나중에 자동 재생(퀴즈 다음 문제 등)을 허락하므로,
// 첫 터치 때 무음을 한 번 틀어 잠금을 풀어 두고 이후 발음은 모두 이 오디오의 주소만 바꿔 튼다.
const SILENT = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='
let player: HTMLAudioElement | null = null
let playToken = 0
const warmed = new Set<string>()

function getPlayer() {
  if (!player) {
    player = new Audio()
    player.preload = 'auto'
  }
  return player
}

if (typeof window !== 'undefined' && typeof Audio !== 'undefined') {
  const unlock = () => {
    window.removeEventListener('touchend', unlock, true)
    window.removeEventListener('click', unlock, true)
    const a = getPlayer()
    if (a.src) return // 이미 발음을 틀었으면 그걸로 풀렸다
    a.src = SILENT
    a.play().catch(() => {})
  }
  window.addEventListener('touchend', unlock, true)
  window.addEventListener('click', unlock, true)
}

function stop() {
  playToken++
  player?.pause()
  if (typeof speechSynthesis !== 'undefined' && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel()
}

/** 곧 누를 것 같은 녹음을 미리 받아 둔다(브라우저 캐시에 남음) */
export function warm(...clips: string[]) {
  if (typeof fetch === 'undefined') return
  for (const c of clips) {
    if (warmed.has(c)) continue
    warmed.add(c)
    fetch(url(c)).catch(() => warmed.delete(c))
  }
}

// 타임라인: 화면 가까이 온 트윗의 녹음만 미리 받는다
const clipsOf = new WeakMap<Element, string[]>()
const io =
  typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue
            warm(...(clipsOf.get(e.target) ?? []))
            io?.unobserve(e.target)
          }
        },
        { rootMargin: '800px 0px' },
      )
    : null

export function warmWhenNear(el: Element | null, clips: string[]) {
  if (!el) return
  if (!io) return warm(...clips)
  clipsOf.set(el, clips)
  io.observe(el)
  return () => io.unobserve(el)
}

function clean(text: string) {
  return text
    .replace(/\*\*/g, '')
    .replace(/\(=.*?\)/g, '')
    .replace(/\[.*?\]/g, ' ')
    .replace(/\(([^)\s]*)\)(?=\w)/g, '$1')
    .replace(/\(([^)]*)\)/g, ' $1 ')
    .replace(/[`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function synth(text: string, rate: number) {
  if (typeof speechSynthesis === 'undefined') return
  const u = new SpeechSynthesisUtterance(clean(text))
  u.lang = 'en-US'
  u.rate = rate
  if (voice) u.voice = voice
  speechSynthesis.speak(u)
}

/**
 * text를 읽는다. clip('w/d01-c01'=단어, 's/d01-c01'=예문)이 있으면 녹음 파일을 먼저 튼다.
 */
export function speak(text: string, rate = BASE_RATE, clip?: string) {
  stop()
  if (!clip || typeof Audio === 'undefined') return synth(text, rate)
  const my = playToken
  const a = getPlayer()
  let fellBack = false
  const fallback = () => {
    if (fellBack || my !== playToken) return // 다른 발음이 이미 시작됐으면 무시
    fellBack = true
    synth(text, rate)
  }
  a.onerror = fallback
  a.src = url(clip)
  a.defaultPlaybackRate = a.playbackRate = rate / BASE_RATE // 주소를 바꾸면 배속이 기본값으로 돌아가서 둘 다 지정
  a.play().catch((e: unknown) => {
    if ((e as Error)?.name !== 'AbortError') fallback()
  })
}

export const speakWord = (w: { id: string; word: string }, rate?: number) => speak(w.word, rate, `w/${w.id}`)
export const speakSentence = (id: string, text: string, rate?: number) => speak(text, rate, `s/${id}`)
