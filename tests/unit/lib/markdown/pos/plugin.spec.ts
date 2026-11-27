import type { Store } from '@traptitech/traq-markdown-it'
import { traQMarkdownIt } from '@traptitech/traq-markdown-it'

import MarkdownIt from 'markdown-it'

import type { PosFeatures } from '/@/lib/markdown/pos/classify'
import type { PosTokenizerLike } from '/@/lib/markdown/pos/plugin'
import { posColoringPlugin } from '/@/lib/markdown/pos/plugin'

const feature = (
  surface_form: string,
  pos: string,
  pos_detail_1 = '*'
): PosFeatures => ({
  surface_form,
  pos,
  pos_detail_1,
  pos_detail_2: '*',
  word_type: 'KNOWN'
})

// 空白区切りで「名詞」とみなすだけの簡易トークナイザ
const fakeTokenizer: PosTokenizerLike = {
  tokenize: text =>
    text
      .split(/(\s+)/)
      .filter(s => s !== '')
      .map(s =>
        s.trim() === ''
          ? feature(s, '記号', '空白')
          : feature(s, '名詞', '一般')
      )
}

describe('posColoringPlugin', () => {
  it('wraps text with span', () => {
    const md = new MarkdownIt()
    posColoringPlugin(md, () => fakeTokenizer)
    expect(md.renderInline('foo bar')).toBe(
      '<span class="pos-n">foo</span> <span class="pos-n">bar</span>'
    )
  })

  it('escapes html', () => {
    const md = new MarkdownIt()
    posColoringPlugin(md, () => fakeTokenizer)
    expect(md.renderInline('<b>')).toBe('<span class="pos-n">&lt;b&gt;</span>')
  })

  it('does nothing when tokenizer is not available', () => {
    const md = new MarkdownIt()
    posColoringPlugin(md, () => undefined)
    expect(md.renderInline('foo bar')).toBe('foo bar')
  })

  it('does not color text in links and code', () => {
    const md = new MarkdownIt()
    posColoringPlugin(md, () => fakeTokenizer)
    expect(md.renderInline('[foo](https://example.com) `bar`')).toBe(
      '<a href="https://example.com">foo</a> <code>bar</code>'
    )
  })

  it('does not color mentions and channel links', () => {
    const store = {
      getUser: () => undefined,
      getChannel: () => ({}),
      getUserGroup: () => undefined,
      getMe: () => undefined,
      getStampByName: () => undefined,
      getUserByName: () => undefined,
      generateChannelHref: () => 'https://example.com/channels/a',
      generateUserHref: () => 'javascript:openUserModal()',
      generateUserGroupHref: () => 'javascript:openGroupModal()'
    } as unknown as Store
    const md = new traQMarkdownIt(store, [], 'https://example.com')
    posColoringPlugin(md.md, () => fakeTokenizer)

    const id = '00000000-0000-0000-0000-000000000000'
    const { renderedText } = md.render(
      [
        `!{"type":"user","raw":"@foo","id":"${id}"}`,
        `!{"type":"channel","raw":"#bar","id":"${id}"}`,
        `!{"type":"group","raw":"@baz","id":"${id}"}`,
        'qux'
      ].join(' ')
    )
    expect(renderedText).toContain('class="message-user-link">@foo</a>')
    expect(renderedText).toContain('class="message-channel-link">#bar</a>')
    expect(renderedText).toContain('class="message-group-link">@baz</a>')
    expect(renderedText).toContain('<span class="pos-n">qux</span>')
  })
})
