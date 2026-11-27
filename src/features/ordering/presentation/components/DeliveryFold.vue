<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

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
</script>

<template>
  <div>
    <button
      v-if="!desk && !needed"
      type="button"
      class="pressable flex min-h-12 w-full items-center gap-2 rounded-lg border border-key-edge bg-key px-3 py-1.5 text-left leading-tight active:bg-tap"
      :aria-expanded="opened"
      :aria-controls="id"
      @click="opened = !opened"
    >
      <AppIcon name="calendar" :size="20" class="shrink-0" />
      <span class="min-w-0 flex-1 font-bold">{{ summary }}</span>
      <span class="shrink-0 text-sm font-semibold text-secondary-text">{{ opened ? t('order.delivery.close') : t('order.delivery.change') }}</span>
    </button>
    <div v-show="open" :id="id" :class="desk || needed ? '' : 'mt-3'">
      <slot />
    </div>
  </div>
</template>
