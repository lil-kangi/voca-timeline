// 한글 자판 상태로 친 글자를 같은 자리의 영문 자판 글자로 바꾼다 (두벌식 기준).
// 브라우저는 키보드 언어를 직접 바꿀 수 없어서, 철자 쓰기에서 한글로 쳐도 영어로 들어가게 한다.
// 예: 'ㅁㅔㅔㅣㄷ'(IME가 '메ㅔㅣㄷ'로 조합) → 'apple'

const JAMO: Record<string, string> = {
  ㄱ: 'r', ㄲ: 'r', ㄴ: 's', ㄷ: 'e', ㄸ: 'e', ㄹ: 'f', ㅁ: 'a', ㅂ: 'q', ㅃ: 'q', ㅅ: 't', ㅆ: 't',
  ㅇ: 'd', ㅈ: 'w', ㅉ: 'w', ㅊ: 'c', ㅋ: 'z', ㅌ: 'x', ㅍ: 'v', ㅎ: 'g',
  ㄳ: 'rt', ㄵ: 'sw', ㄶ: 'sg', ㄺ: 'fr', ㄻ: 'fa', ㄼ: 'fq', ㄽ: 'ft', ㄾ: 'fx', ㄿ: 'fv', ㅀ: 'fg', ㅄ: 'qt',
  ㅏ: 'k', ㅐ: 'o', ㅑ: 'i', ㅒ: 'o', ㅓ: 'j', ㅔ: 'p', ㅕ: 'u', ㅖ: 'p', ㅗ: 'h', ㅘ: 'hk', ㅙ: 'ho',
  ㅚ: 'hl', ㅛ: 'y', ㅜ: 'n', ㅝ: 'nj', ㅞ: 'np', ㅟ: 'nl', ㅠ: 'b', ㅡ: 'm', ㅢ: 'ml', ㅣ: 'l',
}
// 쌍자음·ㅒ·ㅖ는 Shift 글자지만, 답은 소문자로 비교하므로 소문자로 둔다

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']

export const hasHangul = (s: string) => /[ㄱ-ㆎ가-힣]/.test(s)

export function hangulToQwerty(s: string): string {
  let out = ''
  for (const ch of s) {
    const c = ch.charCodeAt(0)
    if (c >= 0xac00 && c <= 0xd7a3) {
      const i = c - 0xac00
      out += JAMO[CHO[Math.floor(i / 588)]] + JAMO[JUNG[Math.floor((i % 588) / 28)]] + (JONG[i % 28] ? JAMO[JONG[i % 28]] : '')
    } else {
      out += JAMO[ch] ?? ch
    }
  }
  return out
}
