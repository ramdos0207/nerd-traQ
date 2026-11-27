import { ref } from 'vue'

import { acceptHMRUpdate, defineStore } from 'pinia'

import { type Diagnosis, diagnoseConnection } from '/@/lib/serviceStatus'
import { convertToRefsStore } from '/@/store/utils/convertToRefsStore'

const useServiceStatusPinia = defineStore('app/serviceStatus', () => {
  /** サーバーに接続できず、ステータス画面を表示している */
  const isUnavailable = ref(false)
  const isDiagnosing = ref(false)
  const diagnosis = ref<Diagnosis>()

  const diagnose = async () => {
    if (isDiagnosing.value) return
    isDiagnosing.value = true
    try {
      diagnosis.value = await diagnoseConnection()
    } finally {
      isDiagnosing.value = false
    }
  }

  const showUnavailable = () => {
    isUnavailable.value = true
    void diagnose()
  }

  return { isUnavailable, isDiagnosing, diagnosis, diagnose, showUnavailable }
})

export const useServiceStatusStore = convertToRefsStore(useServiceStatusPinia)

if (import.meta.hot) {
  import.meta.hot.accept(
    acceptHMRUpdate(useServiceStatusPinia, import.meta.hot)
  )
}
