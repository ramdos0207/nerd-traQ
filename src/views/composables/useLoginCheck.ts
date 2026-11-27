import { onActivated, onBeforeMount, ref } from 'vue'

import { createSingleflight } from '/@/lib/basic/async'
import { setupWebSocket } from '/@/lib/websocket'
import router, { RouteName } from '/@/router'
import { useServiceStatusStore } from '/@/store/app/serviceStatus'
import type { FetchMeFailure } from '/@/store/domain/me'
import { useMeStore } from '/@/store/domain/me'

/**
 * ログイン状態かを確認し、ログインしていなかった場合はログイン画面へ遷移する
 * サーバーに接続できなかった場合はステータス画面を表示する
 */
const performLoginCheck = createSingleflight(
  async (
    fetchMe: () => Promise<object | undefined>,
    getFailure: () => FetchMeFailure | undefined,
    showUnavailable: () => void
  ) => {
    const res = await fetchMe()
    if (res) return

    if (getFailure() !== 'unauthorized') {
      showUnavailable()
      throw new Error('Service unavailable')
    }

    router.replace({
      name: RouteName.Login,
      query: { redirect: `${location.pathname}${location.search}` }
    })
    throw new Error('Login required')
  }
)

/**
 * @param afterCheck ログイン確認後、ログインしていたら実行される
 */
const useLoginCheck = (afterCheck?: () => void) => {
  const { detail, fetchMe, lastFetchFailure } = useMeStore()
  const { showUnavailable } = useServiceStatusStore()
  const isLoginCheckDone = ref(false)

  const hook = async () => {
    // 不整合の防止のため常にリクエストを送る
    try {
      await performLoginCheck(
        fetchMe,
        () => lastFetchFailure.value,
        showUnavailable
      )
    } catch {}

    if (detail.value !== undefined) {
      await setupWebSocket()

      afterCheck?.()
    }

    isLoginCheckDone.value = true
  }
  onBeforeMount(hook)
  onActivated(hook)

  return { isLoginCheckDone }
}

export default useLoginCheck
