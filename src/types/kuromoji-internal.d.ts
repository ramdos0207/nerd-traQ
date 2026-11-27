// kuromoji の内部モジュールの型定義
// 公式の BrowserDictionaryLoader は Node の path モジュールや XHR に依存しているため、
// 辞書の読み込みは自前で行い、内部モジュールを直接利用する

declare module 'kuromoji/src/dict/DynamicDictionaries' {
  class DynamicDictionaries {
    loadTrie(base: Int32Array, check: Int32Array): this
    loadTokenInfoDictionaries(
      tokenInfo: Uint8Array,
      pos: Uint8Array,
      targetMap: Uint8Array
    ): this
    loadConnectionCosts(cc: Int16Array): this
    loadUnknownDictionaries(
      unk: Uint8Array,
      unkPos: Uint8Array,
      unkMap: Uint8Array,
      catMap: Uint8Array,
      compatCatMap: Uint32Array,
      invokeDef: Uint8Array
    ): this
  }
  export = DynamicDictionaries
}

declare module 'kuromoji/src/Tokenizer' {
  import type { IpadicFeatures } from 'kuromoji'
  import type DynamicDictionaries from 'kuromoji/src/dict/DynamicDictionaries'

  class Tokenizer {
    constructor(dic: DynamicDictionaries)
    tokenize(text: string): IpadicFeatures[]
  }
  export = Tokenizer
}
