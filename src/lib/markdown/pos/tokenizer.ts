import type { IpadicFeatures } from 'kuromoji'
import baseUrl from 'kuromoji/dict/base.dat.gz?url'
import ccUrl from 'kuromoji/dict/cc.dat.gz?url'
import checkUrl from 'kuromoji/dict/check.dat.gz?url'
import tidUrl from 'kuromoji/dict/tid.dat.gz?url'
import tidMapUrl from 'kuromoji/dict/tid_map.dat.gz?url'
import tidPosUrl from 'kuromoji/dict/tid_pos.dat.gz?url'
import unkUrl from 'kuromoji/dict/unk.dat.gz?url'
import unkCharUrl from 'kuromoji/dict/unk_char.dat.gz?url'
import unkCompatUrl from 'kuromoji/dict/unk_compat.dat.gz?url'
import unkInvokeUrl from 'kuromoji/dict/unk_invoke.dat.gz?url'
import unkMapUrl from 'kuromoji/dict/unk_map.dat.gz?url'
import unkPosUrl from 'kuromoji/dict/unk_pos.dat.gz?url'
import Tokenizer from 'kuromoji/src/Tokenizer'
import DynamicDictionaries from 'kuromoji/src/dict/DynamicDictionaries'

export type PosTokenizer = {
  tokenize: (text: string) => IpadicFeatures[]
}

const isGzip = (bytes: Uint8Array) =>
  bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b

/**
 * 辞書ファイルを取得する
 *
 * サーバーが `Content-Encoding: gzip` を付けて返した場合はブラウザが展開済みなので、
 * gzip のマジックナンバーを見て展開が必要かどうかを判定する
 */
const fetchDictionary = async (url: string): Promise<ArrayBuffer> => {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to fetch dictionary: ${url} (${res.status})`)
  }
  const buffer = await res.arrayBuffer()
  if (!isGzip(new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength)))) {
    return buffer
  }
  const body = new Response(buffer).body
  if (!body) throw new Error(`Failed to read dictionary: ${url}`)
  return new Response(
    body.pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer()
}

const fetchAll = (urls: readonly string[]) =>
  Promise.all(urls.map(fetchDictionary))

export const loadTokenizer = async (): Promise<PosTokenizer> => {
  const [
    [base, check],
    [tid, tidPos, tidMap],
    [cc],
    [unk, unkPos, unkMap, unkChar, unkCompat, unkInvoke]
  ] = await Promise.all([
    fetchAll([baseUrl, checkUrl]),
    fetchAll([tidUrl, tidPosUrl, tidMapUrl]),
    fetchAll([ccUrl]),
    fetchAll([
      unkUrl,
      unkPosUrl,
      unkMapUrl,
      unkCharUrl,
      unkCompatUrl,
      unkInvokeUrl
    ])
  ])

  /* eslint-disable @typescript-eslint/no-non-null-assertion */
  const dic = new DynamicDictionaries()
    .loadTrie(new Int32Array(base!), new Int32Array(check!))
    .loadTokenInfoDictionaries(
      new Uint8Array(tid!),
      new Uint8Array(tidPos!),
      new Uint8Array(tidMap!)
    )
    .loadConnectionCosts(new Int16Array(cc!))
    .loadUnknownDictionaries(
      new Uint8Array(unk!),
      new Uint8Array(unkPos!),
      new Uint8Array(unkMap!),
      new Uint8Array(unkChar!),
      new Uint32Array(unkCompat!),
      new Uint8Array(unkInvoke!)
    )
  /* eslint-enable @typescript-eslint/no-non-null-assertion */

  return new Tokenizer(dic)
}
