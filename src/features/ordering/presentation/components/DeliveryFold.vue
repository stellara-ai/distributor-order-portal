<script setup lang="ts">
import { computed, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import { revealOpened } from '@/shared/revealOpened'

/**
 * The delivery day and time as one line, "Wed Nov 25 · Any time · Change", so the order's
 * products come first; it opens to the choices. A desk has room for them always.
 */
const props = defineProps<{
  summary: string
  /** Something about the delivery must be chosen again: it stays open. */
  needed: boolean
  desk: boolean
}>()

const { t } = useI18n()
const id = useId()
const opened = ref(false)
// Once settled it does not close under the finger.
watch(
  () => props.needed,
  (needed) => {
    if (needed) opened.value = true
  },
  { immediate: true },
)
const open = computed(() => props.desk || props.needed || opened.value)
const heading = useTemplateRef('heading')
const choices = useTemplateRef('choices')

function toggle() {
  opened.value = !opened.value
  if (opened.value) void revealOpened(heading.value, () => choices.value)
}
</script>

<template>
  <div>
    <button
      v-if="!desk && !needed"
      ref="heading"
      type="button"
      class="pressable flex min-h-12 w-full items-center gap-2 rounded-lg border border-key-edge bg-key px-3 py-1.5 text-left leading-tight active:bg-tap"
      :aria-expanded="opened"
      :aria-controls="id"
      @click="toggle"
    >
      <AppIcon name="calendar" :size="20" class="shrink-0" />
      <span class="min-w-0 flex-1 font-bold">{{ summary }}</span>
      <span class="shrink-0 text-sm font-semibold text-secondary-text">{{ opened ? t('order.delivery.close') : t('order.delivery.change') }}</span>
    </button>
    <!-- Opens to its height rather than snapping, so Send does not jump down under the thumb. -->
    <div
      :id="id"
      class="grid transition-[grid-template-rows,opacity,margin] duration-200 ease-(--ease-out-quick)"
      :class="[open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0', open && !desk && !needed ? 'mt-3' : '']"
      :inert="!open"
    >
      <div ref="choices" class="-m-1.5 min-h-0 overflow-hidden p-1.5">
        <slot />
      </div>
    </div>
  </div>
</template>
