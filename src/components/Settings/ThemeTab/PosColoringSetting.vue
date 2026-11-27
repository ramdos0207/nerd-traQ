<template>
  <div :class="$style.container">
    <div :class="$style.header">
      <div :class="$style.description">
        <h3>品詞ごとの色分け</h3>
        <p>
          メッセージなどのテキストを品詞分解し、品詞ごとに色分けして表示します
          (名詞: 緑、動詞: 赤、形容詞: 黄、助詞などの機能語: 灰、数・記号など:
          青)。有効な場合は初回に約18MBの辞書をダウンロードします。
        </p>
      </div>
      <div>
        <AToggle v-model="enabled" />
      </div>
    </div>
    <template v-if="enabled">
      <div :class="$style.intensity">
        <p>
          色の強さ (0%にするとライトテーマでは黒、ダークテーマでは白になります)
        </p>
        <FormRangeWithValue
          v-model="intensity"
          max-text="100%"
          :min="0"
          :max="100"
          :interval="5"
          :format="format"
        />
      </div>
      <div :class="$style.preview">
        <MarkdownPreview :content="previewText" />
      </div>
    </template>
  </div>
</template>

<script lang="ts" setup>
import AToggle from '/@/components/UI/AToggle.vue'
import FormRangeWithValue from '/@/components/UI/FormRangeWithValue.vue'
import MarkdownPreview from '/@/components/UI/MarkdownPreview.vue'

const enabled = defineModel<boolean>('enabled', { required: true })
const intensity = defineModel<number>('intensity', { required: true })

const format = (v: number) => `${v}%`

const previewText = 'この美しい花は静かに3本咲いているが、とても綺麗だね。'
</script>

<style lang="scss" module>
.container {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
}

.description {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.intensity {
  display: flex;
  flex-direction: column;
}

.preview {
  @include color-ui-primary;
  @include background-secondary;
  padding: 8px 12px;
  border-radius: 4px;
}
</style>
