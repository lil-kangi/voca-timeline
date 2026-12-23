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
const AUDIO_VERSION = 5
const url = (clip: string) => `/audio/${clip}.mp3?v=${AUDIO_VERSION}`

// 오디오는 하나만 만들어 계속 재사용한다.
// 아이폰 사파리는 '사용자가 누른 순간'에 한 번 재생된 오디오만 나중에 자동 재생(퀴즈 다음 문제 등)을 허락하므로,
// 첫 터치 때 무음을 한 번 틀어 잠금을 풀어 두고 이후 발음은 모두 이 오디오의 주소만 바꿔 튼다.
const SILENT = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='
let player: HTMLAudioElement | null = null
let playToken = 0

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

// Day별 발음 묶음(public/audio/pack/dXX.bin, scripts/pack_audio.py): Day 하나 공부할 때 요청 1건으로 끝낸다.
// 파일마다 따로 받으면 한 사람이 Day 하나에 요청 200건 가까이 써서 Vercel CDN 요청 한도를 금방 쓴다.
// 형식: [헤더 길이 4바이트 LE][헤더 JSON {"w/d01-c01": [시작, 길이]}][mp3 바이트들]
type Pack = { data: Uint8Array<ArrayBuffer>; idx: Record<string, [number, number]> }
const packs = new Map<number, Pack>()
const loading = new Set<number>()
const blobUrls = new Map<string, string>()

/** 그 Day의 발음 묶음을 받아 둔다 (타임라인·퀴즈를 열 때 호출) */
export function loadDayAudio(day: number) {
  if (packs.has(day) || loading.has(day) || typeof fetch === 'undefined') return
  loading.add(day)
  fetch(`/audio/pack/d${String(day).padStart(2, '0')}.bin?v=${AUDIO_VERSION}`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((buf) => {
      const n = new DataView(buf).getUint32(0, true)
      const idx = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))
      packs.set(day, { data: new Uint8Array(buf, 4 + n), idx })
    })
    .catch(() => {})
    .finally(() => loading.delete(day))
}

/** 묶음이 있으면 그 안의 소리(blob 주소), 없으면 파일 하나 주소 */
function srcOf(clip: string) {
  const hit = blobUrls.get(clip)
  if (hit) return hit
  const pack = packs.get(Number(clip.slice(3, 5))) // 'w/d01-c01' → 1
  const at = pack?.idx[clip]
  if (pack && at) {
    const u = URL.createObjectURL(new Blob([pack.data.subarray(at[0], at[0] + at[1])], { type: 'audio/mpeg' }))
    blobUrls.set(clip, u)
    return u
  }
  return url(clip)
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

function synth(text: string, rate: number, onEnd?: () => void) {
  if (typeof speechSynthesis === 'undefined') return onEnd?.()
  const u = new SpeechSynthesisUtterance(clean(text))
  if (onEnd) u.onend = u.onerror = () => onEnd()
  u.lang = 'en-US'
  u.rate = rate
  if (voice) u.voice = voice
  speechSynthesis.speak(u)
}

/**
 * text를 읽는다. clip('w/d01-c01'=단어, 's/d01-c01'=예문)이 있으면 녹음 파일을 먼저 튼다.
 * onEnd: 다 읽었을 때 (다른 발음이 끼어들어 끊기면 부르지 않음)
 */
export function speak(text: string, rate = BASE_RATE, clip?: string, onEnd?: () => void) {
  stop()
  if (!clip || typeof Audio === 'undefined') return synth(text, rate, onEnd)
  const my = playToken
  const a = getPlayer()
  let fellBack = false
  const fallback = () => {
    if (fellBack || my !== playToken) return // 다른 발음이 이미 시작됐으면 무시
    fellBack = true
    synth(text, rate, onEnd)
  }
  a.onerror = fallback
  a.onended = () => my === playToken && onEnd?.()
  a.src = srcOf(clip)
  a.defaultPlaybackRate = a.playbackRate = rate / BASE_RATE // 주소를 바꾸면 배속이 기본값으로 돌아가서 둘 다 지정
  a.play().catch((e: unknown) => {
    if ((e as Error)?.name !== 'AbortError') fallback()
  })
}

export const speakWord = (w: { id: string; word: string }, rate?: number, onEnd?: () => void) => speak(w.word, rate, `w/${w.id}`, onEnd)
export const speakSentence = (id: string, text: string, rate?: number) => speak(text, rate, `s/${id}`)
