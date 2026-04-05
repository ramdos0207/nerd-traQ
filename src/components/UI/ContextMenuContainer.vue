<template>
  <teleport to="#message-menu-popup">
    <ClickOutside @click-outside="emit('close')">
      <div
        ref="menuContainerRef"
        :class="$style.toolsMenu"
        :style="{
          '--anchor-y': `${position.y}px`,
          '--translate-x': fitsOnLeft ? '-100%' : '0',
          left: `${position.x}px`
        }"
      >
        <slot />
      </div>
    </ClickOutside>
  </teleport>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'

import ClickOutside from '/@/components/UI/ClickOutside'
import useBoxSize from '/@/composables/dom/useBoxSize'
import type { Point } from '/@/lib/basic/point'

const props = defineProps<{
  position: Point
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const menuContainerRef = ref<HTMLDivElement | null>(null)
const { width } = useBoxSize(menuContainerRef)

const fitsOnLeft = computed(() => {
  const margin = 20
  const menuWidth = width?.value ?? 0
  return props.position.x - menuWidth >= margin
})
</script>

<style lang="scss" module>
.toolsMenu {
  $viewport-margin: 20px;

  @include background-primary;
  @include drop-shadow-default;
  position: absolute;
  top: 0;
  z-index: $z-index-message-element-tools-menu;
  width: max-content;
  max-height: calc(100dvh - 2 * $viewport-margin);
  overflow-y: auto;
  border-radius: 4px;
  transform: translate(
    var(--translate-x, -100%),
    min(var(--anchor-y), calc(100dvh - $viewport-margin - 100%))
  );
}
</style>
