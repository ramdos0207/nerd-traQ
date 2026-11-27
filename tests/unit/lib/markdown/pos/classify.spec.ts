import type { PosFeatures } from '/@/lib/markdown/pos/classify'
import { classifyPos, posColors } from '/@/lib/markdown/pos/classify'
import { getPosColors } from '/@/lib/markdown/pos/color'
import { generatePosColoringCss } from '/@/lib/markdown/pos/style'

const f = (
  pos: string,
  detail1 = '*',
  detail2 = '*',
  surface = 'あ',
  wordType = 'KNOWN'
): PosFeatures => ({
  pos,
  pos_detail_1: detail1,
  pos_detail_2: detail2,
  surface_form: surface,
  word_type: wordType
})

describe('classifyPos', () => {
  it.each([
    [f('名詞', '一般'), 'n'],
    [f('名詞', '固有名詞', '人名'), 'n-person'],
    [f('名詞', '形容動詞語幹'), 'n-adjv'],
    [f('名詞', '数'), 'num'],
    [f('名詞', '接尾', '助数詞'), 'n-counter'],
    [f('動詞', '自立'), 'v'],
    [f('動詞', '非自立'), 'v-dep'],
    [f('形容詞', '自立'), 'a'],
    [f('助動詞'), 'aux'],
    [f('助詞', '格助詞'), 'p-case'],
    [f('助詞', '係助詞'), 'p-bind'],
    [f('助詞', '終助詞'), 'p-final'],
    [f('助詞', '接続助詞'), 'p-conj'],
    [f('助詞', '副助詞／並立助詞／終助詞'), 'p-misc'],
    [f('副詞', '一般'), 'adv'],
    [f('連体詞'), 'adn'],
    [f('接続詞'), 'conj'],
    [f('感動詞'), 'intj'],
    [f('接頭詞', '数接続'), 'pre-num'],
    [f('記号', '句点'), 'sym-punct'],
    [f('記号', '一般'), 'sym'],
    [f('名詞', '固有名詞', '組織', 'Vue', 'UNKNOWN'), 'foreign'],
    [f('名詞', '数', '*', '123', 'UNKNOWN'), 'num'],
    [f('名詞', '一般', '*', '未知語', 'UNKNOWN'), 'n'],
    [f('謎'), 'unk']
  ] as const)('%o -> %s', (features, expected) => {
    expect(classifyPos(features)).toBe(expected)
  })

  it('returns undefined for whitespace', () => {
    expect(classifyPos(f('記号', '空白', '*', ' '))).toBeUndefined()
  })
})

describe('generatePosColoringCss', () => {
  it('generates rules for all categories', () => {
    const css = generatePosColoringCss(getPosColors('light', 0.6))
    for (const category of Object.keys(posColors)) {
      expect(css).toMatch(
        new RegExp(`\\.pos-${category}\\{color:#[\\da-f]{6}\\}`)
      )
    }
  })
})
