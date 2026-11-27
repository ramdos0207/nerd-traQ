import type { MyUserDetail } from '@traptitech/traq'

import { computed, ref, toRefs } from 'vue'
import { useRouter } from 'vue-router'

import { isAxiosError } from 'axios'
import { acceptHMRUpdate, defineStore } from 'pinia'

import useIndexedDbValue from '/@/composables/storage/useIndexedDbValue'
import apis from '/@/lib/apis'
import { deleteToken } from '/@/lib/notification/notification'
import { telemetry } from '/@/lib/telemetry'
import { wsListener } from '/@/lib/websocket'
import { convertToRefsStore } from '/@/store/utils/convertToRefsStore'
import type { UserId } from '/@/types/entity-ids'

/**
 * fetchMe が失敗した理由
 * - unauthorized: 未ログイン (401)
 * - unavailable: サーバーに接続できない・エラーが返ってきた
 */
export type FetchMeFailure = 'unauthorized' | 'unavailable'

export type IDBState = {
  detail: Readonly<MyUserDetail> | undefined
}

const useMeStorePinia = defineStore('domain/me', () => {
  const initialValue: IDBState = {
    detail: undefined
  }
  const router = useRouter()

  // TODO: ログインチェック時にrestoreを待つ必要があるかもしれない
  const [state] = useIndexedDbValue('store/domain/me', 1, {}, initialValue)

  const myId = computed(() => state.detail?.id)
  const lastFetchFailure = ref<FetchMeFailure>()
  let hasTrackedAppStart = false

  const fetchMe = async (
    riseAuthError = true
  ): Promise<MyUserDetail | undefined> => {
    const retryDelayMs = 500 // 0.5 sec
    const retryMaxCount = 5

    for (let i = 0; i < retryMaxCount; i++) {
      try {
        const { data } = await apis.getMe()
        state.detail = data
        lastFetchFailure.value = undefined

        if (!hasTrackedAppStart) {
          hasTrackedAppStart = true
          void telemetry.trackAppStarted()
        }

        return data
      } catch (error) {
        state.detail = undefined

        if (!isAxiosError(error)) {
          // eslint-disable-next-line no-console
          console.error(new Error('Failed to fetchMe:', { cause: error }))
          lastFetchFailure.value = 'unavailable'
          return undefined
        }
        const status = error.response?.status

        // 401 ならリトライせずにすぐ終了する（ループを止める）
        if (status === 401) {
          lastFetchFailure.value = 'unauthorized'
          if (riseAuthError) {
            router.push('/login')
          }
          return undefined
        }
        // FIXME: エラーハンドリングのためにとりあえず retry しています
        // eslint-disable-next-line no-console
        console.warn('Failed to fetchMe, retrying...', { cause: error })
        await new Promise(resolve => setTimeout(resolve, retryDelayMs))
      }
    }

    // eslint-disable-next-line no-console
    console.error(new Error(`Failed to fetchMe after ${retryMaxCount} retry`))
    lastFetchFailure.value = 'unavailable'
    return undefined
  }
  const logout = async ({
    allSession = false
  }: { allSession?: boolean } = {}) => {
    state.detail = undefined
    await apis.logout(undefined, allSession)
    deleteToken()
  }

  const onUserUpdated = (userId: UserId) => {
    if (myId.value !== userId) return
    fetchMe()
  }
  wsListener.on('USER_UPDATED', ({ id }) => {
    onUserUpdated(id)
  })
  wsListener.on('USER_ICON_UPDATED', ({ id }) => {
    onUserUpdated(id)
  })
  wsListener.on('reconnect', () => {
    fetchMe()
  })

  return {
    ...toRefs(state),
    myId,
    lastFetchFailure,
    fetchMe,
    logout
  }
})

export const useMeStore = convertToRefsStore(useMeStorePinia)

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useMeStorePinia, import.meta.hot))
}
