import type { Store, traQMarkdownIt } from '@traptitech/traq-markdown-it'

import useChannelPath from '/@/composables/useChannelPath'
import { embeddingOrigin } from '/@/lib/apis'
import { useBrowserSettings } from '/@/store/app/browserSettings'
import { useMeStore } from '/@/store/domain/me'
import { useChannelsStore } from '/@/store/entities/channels'
import { useGroupsStore } from '/@/store/entities/groups'
import { useStampsStore } from '/@/store/entities/stamps'
import { useUsersStore } from '/@/store/entities/users'

import { isDefined } from '../basic/array'
import { posColoringPlugin } from './pos/plugin'
import type { PosTokenizer } from './pos/tokenizer'

const storeProvider: Store = {
  getUser(id) {
    const { usersMap } = useUsersStore()
    return usersMap.value.get(id)
  },
  getChannel(id) {
    const { channelsMap } = useChannelsStore()
    return channelsMap.value.get(id)
  },
  getUserGroup(id) {
    const { userGroupsMap } = useGroupsStore()
    return userGroupsMap.value.get(id)
  },
  getMe() {
    const { detail } = useMeStore()
    return detail.value
  },
  getStampByName(name) {
    const { getStampByName } = useStampsStore()
    return getStampByName(name)
  },
  getUserByName(name) {
    const { findUserByName } = useUsersStore()
    return findUserByName(name)
  },
  generateChannelHref(id) {
    const { channelIdToLink } = useChannelPath()
    return `${embeddingOrigin}${channelIdToLink(id) as string}`
  },
  generateUserHref(id) {
    return `javascript:openUserModal(${encodeURIComponent(JSON.stringify(id))})`
  },
  generateUserGroupHref(id) {
    return `javascript:openGroupModal(${encodeURIComponent(
      JSON.stringify(id)
    )})`
  }
}

let md: traQMarkdownIt
let initialization: Promise<void> | undefined
let isReady = false

let posTokenizer: PosTokenizer | undefined
let posTokenizerLoading: Promise<PosTokenizer | undefined> | undefined
let isPosTokenizerSettled = false
// render/renderInline の実行中のみ品詞の色分けを行う (parse の結果には影響させない)
let isPosColoringActive = false

const isPosColoringEnabled = () => {
  const { posColoring } = useBrowserSettings()
  return posColoring.value
}

/**
 * 品詞の色分け用の形態素解析器を読み込む
 * 辞書が大きいので、設定が有効になって初めて読み込む
 */
const preparePosTokenizer = () => {
  if (posTokenizer) return Promise.resolve(posTokenizer)
  if (posTokenizerLoading) return posTokenizerLoading

  // 失敗した場合は再読み込みせず、色分けなしで表示する (リロードで再試行される)
  posTokenizerLoading = import('./pos/tokenizer')
    .then(({ loadTokenizer }) => loadTokenizer())
    .then(
      tokenizer => {
        posTokenizer = tokenizer
        return tokenizer
      },
      (error: unknown) => {
        // eslint-disable-next-line no-console
        console.error('Failed to load tokenizer for POS coloring:', error)
        return undefined
      }
    )
    .finally(() => {
      isPosTokenizerSettled = true
    })
  return posTokenizerLoading
}

/**
 * 品詞の色分けが有効なら形態素解析器の準備を待つ
 */
const preparePosColoring = async () => {
  if (!isPosColoringEnabled()) return
  await preparePosTokenizer()
}

const withPosColoring = <T>(fn: () => T): T => {
  isPosColoringActive = isPosColoringEnabled()
  try {
    return fn()
  } finally {
    isPosColoringActive = false
  }
}

const autoDirectionTokenTypes = new Set([
  'paragraph_open',
  'heading_open',
  'list_item_open',
  'th_open',
  'td_open'
])

const loadMd = async () => {
  if (md) return
  const { traQMarkdownIt } = await import('./traq-markdown-it')
  md = new traQMarkdownIt(storeProvider, [], embeddingOrigin)
  md.md.core.ruler.after('inline', 'bidi-auto-direction', state => {
    for (const token of state.tokens) {
      if (autoDirectionTokenTypes.has(token.type)) {
        token.attrSet('dir', 'auto')
      }
    }
  })
  posColoringPlugin(md.md, () =>
    isPosColoringActive ? posTokenizer : undefined
  )
}

const prepareMarkdown = () => {
  if (initialization) return initialization

  const { usersMapInitialFetchPromise } = useUsersStore()
  const { userGroupsMapInitialFetchPromise } = useGroupsStore()
  const { bothChannelsMapInitialFetchPromise } = useChannelsStore()
  const { stampsMapInitialFetchPromise } = useStampsStore()

  initialization = Promise.all([
    usersMapInitialFetchPromise,
    userGroupsMapInitialFetchPromise,
    bothChannelsMapInitialFetchPromise,
    stampsMapInitialFetchPromise,
    loadMd()
  ]).then(
    () => {
      isReady = true
    },
    (error: unknown) => {
      initialization = undefined
      throw error
    }
  )

  return initialization
}

export const render = async (text: string) => {
  await Promise.all([prepareMarkdown(), preparePosColoring()])
  return withPosColoring(() => md.render(text))
}

export const renderInlineIfReady = (text: string) => {
  if (!isReady) return undefined
  // 色分けが有効なのに形態素解析器の準備ができていない場合は非同期の方に任せる
  if (isPosColoringEnabled() && !isPosTokenizerSettled) return undefined
  return withPosColoring(() => md.renderInline(text))
}

export const renderInline = async (text: string) => {
  await Promise.all([prepareMarkdown(), preparePosColoring()])
  return withPosColoring(() => md.renderInline(text))
}

export const parse = async (text: string) => {
  await prepareMarkdown()
  return md.md.parse(text, {})
}

export const isEmbeddedLink = async (text: string) => {
  await prepareMarkdown()
  return isDefined(md.embeddingExtractor.urlToEmbeddingData(text))
}
