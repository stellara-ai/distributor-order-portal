<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** A line taken out with one tap, or the order replaced by a favorite, and the way to put it back, for a few seconds. */
defineProps<{ text: string }>()
const emit = defineEmits<{ undo: [] }>()

const { t } = useI18n()
</script>

<template>
  <p class="flex items-center justify-between gap-3 bg-ink py-1 pr-1.5 pl-4 text-sm text-ground" role="status">
    <span class="min-w-0 [overflow-wrap:anywhere]">{{ text }}</span>
    <button type="button" class="pressable min-h-11 shrink-0 rounded-lg px-3 font-semibold active:bg-ground/15" @click="emit('undo')">
      {{ t('order.remove.undo') }}
    </button>
  </p>
</template>
