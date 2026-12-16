import { describe, expect, it } from 'vitest'
import { WORDS } from './data'
import { makeQuestion, checkSpell, canSpell, type QType } from './quiz'

const types: QType[] = ['meaning', 'reverse', 'listen', 'blank', 'spell']
const fakePost = (w: string) => ({ en: `We need to **${w}** this today.`, ko: '', tw: '' })

describe('모든 단어 x 모든 유형 출제 검사', () => {
  it('정답이 보기에 정확히 1번, 보기 4개, 중복 없음', () => {
    const problems: string[] = []
    for (const w of WORDS) {
      for (const t of types) {
        const q = makeQuestion(w.id, t, fakePost(w.word))
        if (q.type === 'spell') {
          if (!q.accept?.length) problems.push(`${w.id} spell accept 없음`)
          else if (!checkSpell(q, q.accept[0])) problems.push(`${w.id} spell 정답 불인정`)
          continue
        }
        const cnt = q.options.filter((o) => o === q.answer).length
        if (cnt !== 1) problems.push(`${w.id} ${t} 정답 ${cnt}번: ${q.options.join(' | ')}`)
        if (q.options.length !== 4) problems.push(`${w.id} ${t} 보기 ${q.options.length}개`)
        if (new Set(q.options).size !== q.options.length) problems.push(`${w.id} ${t} 보기 중복`)
      }
    }
    if (problems.length) console.log(problems.slice(0, 30).join('\n'), `\n총 ${problems.length}`)
    expect(problems.length).toBe(0)
  }, 120000)
  it('철자 가능 단어 수', () => {
    console.log('spellable', WORDS.filter(canSpell).length, '/', WORDS.length)
  })
})
