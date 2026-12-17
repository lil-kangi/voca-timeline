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

let current: HTMLAudioElement | null = null

function stop() {
  if (current) {
    current.pause()
    current = null
  }
  if (typeof speechSynthesis !== 'undefined' && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel()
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
  const a = new Audio(`/audio/${clip}.mp3`)
  a.playbackRate = rate / BASE_RATE
  current = a
  let fellBack = false
  const fallback = () => {
    if (fellBack || current !== a) return // 다른 발음이 이미 시작됐으면 무시
    fellBack = true
    current = null
    synth(text, rate)
  }
  a.onerror = fallback
  a.play().catch((e: unknown) => {
    if ((e as Error)?.name !== 'AbortError') fallback()
  })
}

export const speakWord = (w: { id: string; word: string }, rate?: number) => speak(w.word, rate, `w/${w.id}`)
export const speakSentence = (id: string, text: string, rate?: number) => speak(text, rate, `s/${id}`)
