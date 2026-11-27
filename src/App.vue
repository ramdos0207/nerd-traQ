<template>
  <div :class="$style.app" :data-is-mobile="$boolAttr(isMobile)">
    <router-view v-slot="{ Component }">
      <keep-alive>
        <component :is="Component" />
      </keep-alive>
    </router-view>
    <ModalContainer />
    <ToastContainer />
    <StampPickerContainer />
    <ServiceStatusView v-if="isUnavailable" />
  </div>
</template>

<script lang="ts">
import type { Ref } from 'vue'
import { computed, watch, watchEffect } from 'vue'

import useDocumentTitle from '/@/composables/document/useDocumentTitle'
import useHtmlDataset from '/@/composables/document/useHtmlDataset'
import { useThemeVariables } from '/@/composables/document/useThemeVariables'
import { useBeforeUnload } from '/@/composables/dom/useBeforeUnload'
import useResponsive from '/@/composables/useResponsive'
import { getPosColors } from '/@/lib/markdown/pos/color'
import {
  generatePosColoringCss,
  posColoringDatasetKey
} from '/@/lib/markdown/pos/style'
import { useBrowserSettings } from '/@/store/app/browserSettings'
import { useThemeSettings } from '/@/store/app/themeSettings'
import { useTts } from '/@/store/app/tts'

const useQallConfirmer = () => {
  //TODO: 適切な変数にする
  const isCurrentDevice = computed(() => false)

  useBeforeUnload(isCurrentDevice, 'Qall中ですが本当に終了しますか？')
}

const useThemeObserver = () => {
  const { currentTheme } = useThemeSettings()
  const themeColor = computed(() => currentTheme.value.browser.themeColor)

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const $themeColor = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]'
  )!
  $themeColor.content = themeColor.value

  watchEffect(() => {
    if ($themeColor.content !== themeColor.value) {
      $themeColor.content = themeColor.value
    }
  })

  const codeHighlight = computed(
    () => currentTheme.value.markdown.codeHighlight
  )
  useHtmlDataset('codeHighlight', codeHighlight)

  const stampEdge = computed(() => currentTheme.value.specific.stampEdgeEnable)
  useHtmlDataset('stampEdge', stampEdge)
}

const useEcoModeObserver = () => {
  const { ecoMode } = useBrowserSettings()
  useHtmlDataset('ecoMode', ecoMode)
}

const usePosColoringObserver = () => {
  const { posColoring, posColoringIntensity } = useBrowserSettings()
  const { currentTheme } = useThemeSettings()
  useHtmlDataset(posColoringDatasetKey, posColoring)

  const css = computed(() =>
    generatePosColoringCss(
      getPosColors(
        currentTheme.value.browser.colorScheme === 'dark' ? 'dark' : 'light',
        posColoringIntensity.value / 100,
        {
          background: currentTheme.value.basic.background.primary.fallback,
          text: currentTheme.value.basic.ui.primary.fallback
        }
      )
    )
  )

  const styleTagId = 'pos-coloring-style'
  const styleTag =
    document.getElementById(styleTagId) ?? document.createElement('style')
  styleTag.id = styleTagId
  document.head.append(styleTag)
  watchEffect(() => {
    styleTag.textContent = css.value
  })
}

const useThemeStyleTag = (style: Ref<Record<string, string>>) => {
  const styleText = computed(
    () =>
      `:root {
${Object.entries(style.value)
  .map(([key, value]) => `${key}:${value}`)
  .join(';')}
}`
  )

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const themeStyleTag = document.getElementById('theme-style')!
  watchEffect(() => {
    themeStyleTag.textContent = styleText.value
  })
}
</script>

<script lang="ts" setup>
import StampPickerContainer from '/@/components/Main/StampPicker/StampPickerContainer.vue'
import ModalContainer from '/@/components/Modal/ModalContainer.vue'
import ServiceStatusView from '/@/components/ServiceStatus/ServiceStatusView.vue'
import ToastContainer from '/@/components/Toast/ToastContainer.vue'
import { useTelemetrySnapshots } from '/@/composables/useTelemetrySnapshots'
import { useFeatureFlagSettings } from '/@/store/app/featureFlagSettings'
import { useServiceStatusStore } from '/@/store/app/serviceStatus'

const { featureFlags } = useFeatureFlagSettings()
const { isUnavailable } = useServiceStatusStore()

useTelemetrySnapshots()

watch(
  () => featureFlags.value.contain_strict_alternate.enabled,
  enabled => {
    document.body.style.setProperty(
      '--contain-strict',
      enabled ? 'inline-size layout paint style' : 'strict'
    )
  },
  { immediate: true }
)

useTts()

const { isMobile } = useResponsive()

useDocumentTitle()
useQallConfirmer()

useThemeObserver()
useEcoModeObserver()
usePosColoringObserver()

const themeVariables = useThemeVariables()
useThemeStyleTag(themeVariables)
</script>

<style lang="scss" module>
.app {
  @include background-secondary;
  position: fixed;
  top: 0;
  right: 0;
  width: 100%;
  height: 100%;
  padding-bottom: env(safe-area-inset-bottom);
}
</style>
