import { readFile } from 'node:fs/promises'
import path from 'node:path'

import MarkdownIt from 'markdown-it'

import type { PosCategory } from '/@/lib/markdown/pos/classify'
import { classifyPos } from '/@/lib/markdown/pos/classify'
import { posColoringPlugin } from '/@/lib/markdown/pos/plugin'
import type { PosTokenizer } from '/@/lib/markdown/pos/tokenizer'
import { loadTokenizer } from '/@/lib/markdown/pos/tokenizer'

const rootDir = path.resolve(__dirname, '../../../../..')

// Vite の `?url` で解決された辞書の URL をファイルシステムから読む
const fetchFromFs = async (input: string | URL | Request) => {
  const url = typeof input === 'string' ? input : input.toString()
  const filePath = url.startsWith('/@fs/')
    ? url.slice('/@fs'.length)
    : path.join(rootDir, url)
  return new Response(await readFile(filePath))
}

describe('POS tokenizer', () => {
  let tokenizer: PosTokenizer

  beforeAll(async () => {
    vi.stubGlobal('fetch', vi.fn(fetchFromFs))
    tokenizer = await loadTokenizer()
    vi.unstubAllGlobals()
  }, 60_000)

  const categoriesOf = (text: string) =>
    tokenizer.tokenize(text).map(t => [t.surface_form, classifyPos(t)] as const)

  it('classifies basic parts of speech', () => {
    const result = new Map<string, PosCategory | undefined>(
      categoriesOf('美しい花が静かに咲いている')
    )
    expect(result.get('美しい')).toBe('a')
    expect(result.get('花')).toBe('n')
    expect(result.get('が')).toBe('p-case')
    expect(result.get('静か')).toBe('n-adjv')
    expect(result.get('咲い')).toBe('v')
    expect(result.get('て')).toBe('p-conj')
    expect(result.get('いる')).toBe('v-dep')
  })

  it('classifies particles and auxiliary verbs', () => {
    const result = new Map<string, PosCategory | undefined>(
      categoriesOf('私は3個食べたよ。')
    )
    expect(result.get('私')).toBe('n-pron')
    expect(result.get('は')).toBe('p-bind')
    expect(result.get('3')).toBe('num')
    expect(result.get('個')).toBe('n-counter')
    expect(result.get('た')).toBe('aux')
    expect(result.get('よ')).toBe('p-final')
    expect(result.get('。')).toBe('sym-punct')
  })

  it('treats unknown alphabet words as foreign', () => {
    const result = new Map<string, PosCategory | undefined>(
      categoriesOf('traQを使う')
    )
    expect(result.get('traQ')).toBe('foreign')
  })

  it('colors markdown text through the plugin', () => {
    const md = new MarkdownIt()
    posColoringPlugin(md, () => tokenizer)
    const html = md.render('**猫**が[リンク](https://example.com)を見る')
    expect(html).toContain('<strong><span class="pos-n">猫</span></strong>')
    expect(html).toContain('<span class="pos-p-case">が</span>')
    expect(html).toContain('>リンク</a>')
    expect(html).toContain('<span class="pos-v">見る</span>')
  })

  it('splits morphemes across inline markup', () => {
    const md = new MarkdownIt()
    posColoringPlugin(md, () => tokenizer)
    // 「食べ」が強調の境界をまたいでも、それぞれの部分が動詞として色分けされる
    expect(md.renderInline('食**べた**')).toBe(
      '<span class="pos-v">食</span><strong><span class="pos-v">べ</span><span class="pos-aux">た</span></strong>'
    )
  })

  it('keeps surface forms aligned with the original text', () => {
    const text = 'Hello,  世界！ 　全角スペース\tタブ😀絵文字'
    expect(
      tokenizer
        .tokenize(text)
        .map(t => t.surface_form)
        .join('')
    ).toBe(text)
  })
})
