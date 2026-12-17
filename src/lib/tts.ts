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

let current: HTMLAudioElement | null = null
/** 한 번 튼 단어는 오디오 객체를 재사용해 다시 누를 때 바로 나오게 */
const players = new Map<string, HTMLAudioElement>()
const warmed = new Set<string>()

function stop() {
  if (current) {
    current.pause()
    current = null
  }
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
  let a = players.get(clip)
  if (!a) {
    a = new Audio(url(clip))
    a.preload = 'auto'
    if (players.size > 300) players.delete(players.keys().next().value!)
    players.set(clip, a)
  } else a.currentTime = 0
  a.playbackRate = rate / BASE_RATE
  current = a
  const playing = a
  let fellBack = false
  const fallback = () => {
    if (fellBack || current !== playing) return // 다른 발음이 이미 시작됐으면 무시
    fellBack = true
    current = null
    players.delete(clip)
    synth(text, rate)
  }
  a.onerror = fallback
  a.play().catch((e: unknown) => {
    if ((e as Error)?.name !== 'AbortError') fallback()
  })
}

export const speakWord = (w: { id: string; word: string }, rate?: number) => speak(w.word, rate, `w/${w.id}`)
export const speakSentence = (id: string, text: string, rate?: number) => speak(text, rate, `s/${id}`)
