<template>
  <div :class="$style.container" role="alert">
    <div :class="$style.content">
      <h1 :class="$style.title">サーバーに接続できません</h1>

      <p v-if="isDiagnosing || !diagnosis" :class="$style.summary">
        接続状況を確認しています...
      </p>
      <p v-else :class="$style.summary">{{ summary }}</p>

      <ul v-if="diagnosis" :class="$style.checks">
        <li :class="$style.check">
          <span :class="$style.mark" :data-state="internetState">
            {{ markOf(internetState) }}
          </span>
          <span>インターネット接続</span>
        </li>
        <li :class="$style.check">
          <span
            :class="$style.mark"
            :data-state="stateOf(diagnosis.backend.result)"
          >
            {{ markOf(stateOf(diagnosis.backend.result)) }}
          </span>
          <span>
            traQ サーバー
            <bdi dir="ltr" :class="$style.origin">
              {{ diagnosis.backend.origin ?? '(未設定)' }}
            </bdi>
          </span>
          <span :class="$style.detail">
            {{ detailOf(diagnosis.backend.result) }}
          </span>
        </li>
        <li :class="$style.check">
          <span
            :class="$style.mark"
            :data-state="stateOf(diagnosis.host.result)"
          >
            {{ markOf(stateOf(diagnosis.host.result)) }}
          </span>
          <span>
            nerd-traQ サーバー
            <bdi dir="ltr" :class="$style.origin">
              {{ diagnosis.host.origin }}
            </bdi>
          </span>
          <span :class="$style.detail">
            {{ detailOf(diagnosis.host.result) }}
          </span>
        </li>
      </ul>

      <div :class="$style.buttons">
        <FormButton label="再読み込み" @click="reload" />
        <FormButton
          label="再確認"
          type="secondary"
          :loading="isDiagnosing"
          @click="diagnose"
        />
        <FormButton label="ログイン画面へ" type="tertiary" @click="toLogin" />
      </div>

      <div :class="$style.statusPage">
        <a
          :href="STATUS_PAGE_URL"
          target="_blank"
          rel="noopener noreferrer"
          :class="$style.statusLink"
        >
          {{ STATUS_PAGE_URL }}
        </a>
        <iframe
          :src="STATUS_PAGE_URL"
          :class="$style.iframe"
          title="traP サービスステータス"
          referrerpolicy="no-referrer"
        />
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'

import FormButton from '/@/components/UI/FormButton.vue'
import type { ProbeResult } from '/@/lib/serviceStatus'
import { STATUS_PAGE_URL } from '/@/lib/serviceStatus'
import router, { RouteName } from '/@/router'
import { useServiceStatusStore } from '/@/store/app/serviceStatus'

type CheckState = 'ok' | 'ng' | 'unknown' | 'skipped'

const { diagnosis, isDiagnosing, diagnose, isUnavailable } =
  useServiceStatusStore()

const summary = computed(() => {
  switch (diagnosis.value?.conclusion) {
    case 'offline':
      return 'インターネットに接続されていないようです。ネットワーク接続を確認してください。'
    case 'backend-down':
      return 'traQ サーバーに接続できません。サーバーで障害が発生しています。Discordを確認してください。'
    case 'host-down':
      return 'traQ サーバーは応答していますが、nerd-traQ に接続できません。traQ 本番環境をご利用ください。'
    case 'me-failed':
      return 'サーバーは応答していますが、ユーザー情報の取得に失敗しました。原因に心当たりが無い場合はfeedbackしてください。'
    default:
      return ''
  }
})

const internetState = computed<CheckState>(() =>
  diagnosis.value?.online ? 'ok' : 'ng'
)

const stateOf = (r: ProbeResult): CheckState => {
  switch (r.kind) {
    case 'ok':
      return 'ok'
    case 'reachable':
      return 'unknown'
    case 'skipped':
      return 'skipped'
    default:
      return 'ng'
  }
}

const markOf = (s: CheckState) => {
  switch (s) {
    case 'ok':
      return '✓'
    case 'ng':
      return '✗'
    case 'unknown':
      return '?'
    case 'skipped':
      return '–'
  }
}

const detailOf = (r: ProbeResult) => {
  switch (r.kind) {
    case 'ok':
      return '正常'
    case 'http-error':
      return `HTTP ${r.status}`
    case 'reachable':
      return '応答あり (詳細不明)'
    case 'unreachable':
      return '接続できません'
    case 'skipped':
      return '未確認'
  }
}

const reload = () => {
  location.reload()
}

const toLogin = () => {
  isUnavailable.value = false
  router.push({
    name: RouteName.Login,
    query: { redirect: `${location.pathname}${location.search}` }
  })
}
</script>

<style lang="scss" module>
.container {
  @include color-ui-primary;
  @include background-primary;
  position: fixed;
  inset: 0;
  z-index: $z-index-service-status;
  overflow-y: auto;
  padding: 2rem 1rem;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 960px;
  height: 100%;
  margin: 0 auto;
}

.title {
  @include size-h1;
  font-weight: bold;
}

.summary {
  @include size-body1;
}

.checks {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  list-style: none;
}

.check {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.mark {
  display: inline-block;
  width: 1.25rem;
  font-weight: bold;
  text-align: center;
  &[data-state='ok'] {
    color: #2e7d32;
  }
  &[data-state='ng'] {
    color: #d32f2f;
  }
  &[data-state='unknown'] {
    color: #ed6c02;
  }
  &[data-state='skipped'] {
    @include color-ui-secondary;
  }
}

.origin {
  @include color-ui-secondary;
  @include size-body2;
}

.detail {
  @include color-ui-secondary;
  @include size-body2;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.statusPage {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 480px;
  gap: 0.25rem;
}

.statusLink {
  @include size-body2;
  @include color-accent-primary;
  align-self: flex-start;
}

.iframe {
  flex: 1;
  width: 100%;
  border: none;
  border-radius: 8px;
  background: #fff;
}
</style>
