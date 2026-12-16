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

export const ttsSupported = () => typeof speechSynthesis !== 'undefined'

export function speak(text: string, rate = 0.95) {
  if (!ttsSupported()) return
  const clean = text.replace(/\(=.*?\)/g, '').replace(/\[.*?\]/g, ' ').replace(/\(([^)]*)\)/g, ' $1 ').replace(/[`~]/g, '').replace(/\s+/g, ' ').trim()
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(clean)
  u.lang = 'en-US'
  u.rate = rate
  if (voice) u.voice = voice
  speechSynthesis.speak(u)
}
