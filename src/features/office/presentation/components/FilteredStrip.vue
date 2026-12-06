<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * Above an order opened from a search: that the swipe turns through what was found, what was asked,
 * where this order stands ("3 of 7"), and ✕ to leave the search and turn through every order.
 */
defineProps<{ asked: string; at: number; of?: number }>()
const emit = defineEmits<{ leave: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="mb-2 flex items-center gap-2 rounded-lg bg-chosen py-1 pr-1 pl-3 text-sm text-brand-text" role="status">
    <AppIcon name="filter" :size="18" class="shrink-0" />
    <span class="min-w-0 flex-1 truncate">{{ asked }}</span>
    <span v-if="of !== undefined && at >= 0" class="tabular shrink-0 whitespace-nowrap">{{ t('find.position', { at: at + 1, of }) }}</span>
    <button type="button" class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-tap" :aria-label="t('find.leaveSearch')" @click="emit('leave')">
      <AppIcon name="close" :size="18" />
    </button>
  </div>
</template>
