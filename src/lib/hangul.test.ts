import { describe, expect, it } from 'vitest'
import { hangulToQwerty, hasHangul } from './hangul'
import { WORDS } from './data'
import { canSpell } from './quiz'

// 영문 자판 글자를 두벌식 IME가 조합하는 방식으로 한글로 만든다 (실제 입력 흉내)
const KEY: Record<string, string> = {
  q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ',
  a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ',
  z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ',
}
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']
const V2: Record<string, string> = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ' }
const C2: Record<string, string> = { ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ' }
const isV = (j: string) => JUNG.includes(j)

function imeCompose(word: string): string {
  const jamo = [...word].map((c) => KEY[c] ?? c)
  let out = ''
  let cho = '', jung = '', jong = ''
  const flush = () => {
    if (cho && jung) out += String.fromCharCode(0xac00 + CHO.indexOf(cho) * 588 + JUNG.indexOf(jung) * 28 + JONG.indexOf(jong))
    else out += cho + jung + jong
    cho = jung = jong = ''
  }
  for (const j of jamo) {
    if (!/[ㄱ-ㅣ]/.test(j)) { flush(); out += j; continue }
    if (isV(j)) {
      if (cho && !jung) jung = j
      else if (jung && !jong && V2[jung + j]) jung = V2[jung + j]
      else if (jong) {
        // 받침이 다음 글자 초성으로 넘어감 (겹받침이면 뒤쪽만)
        const pair = Object.entries(C2).find(([, v]) => v === jong)
        const move = pair ? pair[0][1] : jong
        jong = pair ? pair[0][0] : ''
        flush(); cho = move; jung = j
      } else { flush(); out += j }
    } else {
      if (cho && jung && !jong && JONG.includes(j)) jong = j
      else if (jong && C2[jong + j]) jong = C2[jong + j]
      else { flush(); cho = j }
    }
  }
  flush()
  return out
}

describe('hangulToQwerty', () => {
  it('한글 자판으로 친 단어를 영문으로 되돌린다', () => {
    expect(hangulToQwerty('메ㅔㅣㄷ')).toBe('apple')
    expect(hangulToQwerty(imeCompose('apple'))).toBe('apple')
    expect(hangulToQwerty('apple')).toBe('apple')
    expect(hangulToQwerty('ㅎ')).toBe('g')
    expect(hasHangul('abc')).toBe(false)
    expect(hasHangul('메')).toBe(true)
  })

  it('철자 쓰기 정답 전부: 한글 자판으로 쳐도 그대로 복원된다', () => {
    const bad: string[] = []
    for (const w of WORDS.filter(canSpell)) {
      const ans = w.word.replace(/\(=.*?\)/g, '').replace(/[()]/g, '').trim().toLowerCase()
      const typed = imeCompose(ans)
      if (hangulToQwerty(typed) !== ans) bad.push(`${ans} → ${typed} → ${hangulToQwerty(typed)}`)
    }
    expect(bad).toEqual([])
  })
})
