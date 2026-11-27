import type MarkdownIt from 'markdown-it'
import type Token from 'markdown-it/lib/token.mjs'

import type { PosCategory, PosFeatures } from './classify'
import { classifyPos } from './classify'
import { posClassName } from './style'

export type PosTokenizerLike = {
  tokenize: (text: string) => PosFeatures[]
}

type Morpheme = {
  start: number
  end: number
  category: PosCategory | undefined
}

// リンクとして扱うトークン (メンション・チャンネルリンクは traq_extends_link_*)
const linkOpenTokenTypes = new Set(['link_open', 'traq_extends_link_open'])
const linkCloseTokenTypes = new Set(['link_close', 'traq_extends_link_close'])

/**
 * 文中の装飾 (強調やリンクなど) をまたいで一続きの文として解析するためのトークン
 * これら以外のトークン (改行やスタンプ、コードなど) が来たら文を区切る
 */
const transparentTokenTypes = new Set([
  'strong_open',
  'strong_close',
  'em_open',
  'em_close',
  's_open',
  's_close',
  'mark_open',
  'mark_close',
  'spoiler_open',
  'spoiler_close',
  ...linkOpenTokenTypes,
  ...linkCloseTokenTypes
])

const analyze = (text: string, tokenizer: PosTokenizerLike): Morpheme[] => {
  const morphemes: Morpheme[] = []
  let pos = 0
  for (const features of tokenizer.tokenize(text)) {
    const start = pos
    pos += features.surface_form.length
    morphemes.push({ start, end: pos, category: classifyPos(features) })
  }
  // 形態素を連結したものが元の文と一致しない場合は位置がずれるので色分けしない
  if (pos !== text.length) {
    return [{ start: 0, end: text.length, category: undefined }]
  }
  return morphemes
}

/**
 * 文全体の形態素のうち [start, end) の範囲に含まれる部分を、品詞ごとに span で囲んだ HTML にする
 * 形態素が範囲の境界をまたいでいる場合は、範囲内の部分だけを出力する
 */
const renderRange = (
  text: string,
  morphemes: readonly Morpheme[],
  start: number,
  end: number,
  escapeHtml: (str: string) => string
) => {
  let html = ''
  for (const m of morphemes) {
    if (m.end <= start) continue
    if (m.start >= end) break
    const escaped = escapeHtml(
      text.slice(Math.max(m.start, start), Math.min(m.end, end))
    )
    html +=
      m.category === undefined
        ? escaped
        : `<span class="${posClassName(m.category)}">${escaped}</span>`
  }
  return html
}

/**
 * テキストを形態素解析して、品詞ごとに span で囲んだ HTML を返す
 */
export const renderPosColoredHtml = (
  text: string,
  tokenizer: PosTokenizerLike,
  escapeHtml: (str: string) => string
) => renderRange(text, analyze(text, tokenizer), 0, text.length, escapeHtml)

const colorChildren = (
  children: Token[],
  tokenizer: PosTokenizerLike,
  escapeHtml: (str: string) => string,
  TokenClass: typeof Token
): Token[] => {
  const result: Token[] = []

  // 一続きの文を構成するトークン列
  let run: Token[] = []
  // run の先頭時点でのリンクの深さ
  let runStartLinkDepth = 0
  let linkDepth = 0

  const flush = () => {
    if (run.length === 0) return

    const text = run
      .filter(t => t.type === 'text')
      .map(t => t.content)
      .join('')
    const morphemes = text === '' ? [] : analyze(text, tokenizer)

    let offset = 0
    let depth = runStartLinkDepth
    for (const token of run) {
      if (linkOpenTokenTypes.has(token.type)) depth++
      if (linkCloseTokenTypes.has(token.type)) depth = Math.max(0, depth - 1)
      if (token.type !== 'text') {
        result.push(token)
        continue
      }

      const start = offset
      offset += token.content.length
      // リンク (メンション・チャンネルリンクを含む) の中のテキストは
      // リンクだとわかるように色分けしない (文脈としては使う)
      if (depth > 0 || token.content === '') {
        result.push(token)
        continue
      }

      const htmlToken = new TokenClass('html_inline', '', 0)
      htmlToken.content = renderRange(
        text,
        morphemes,
        start,
        offset,
        escapeHtml
      )
      result.push(htmlToken)
    }
    run = []
  }

  for (const token of children) {
    if (token.type === 'text' || transparentTokenTypes.has(token.type)) {
      if (run.length === 0) runStartLinkDepth = linkDepth
      run.push(token)
    } else {
      flush()
      result.push(token)
    }
    if (linkOpenTokenTypes.has(token.type)) linkDepth++
    if (linkCloseTokenTypes.has(token.type)) {
      linkDepth = Math.max(0, linkDepth - 1)
    }
  }
  flush()

  return result
}

/**
 * インライントークン中のテキストを品詞ごとに色分けする markdown-it プラグイン
 *
 * `getTokenizer` が undefined を返す間 (無効時や辞書の読み込み前) は何もしない
 */
export const posColoringPlugin = (
  md: MarkdownIt,
  getTokenizer: () => PosTokenizerLike | undefined
) => {
  md.core.ruler.push('pos-coloring', state => {
    const tokenizer = getTokenizer()
    if (!tokenizer) return

    for (const blockToken of state.tokens) {
      if (blockToken.type !== 'inline' || !blockToken.children) continue
      blockToken.children = colorChildren(
        blockToken.children,
        tokenizer,
        md.utils.escapeHtml,
        state.Token
      )
    }
  })
}
