<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'

/**
 * Above the review of an order filled from a favorite: which one (on a phone only: a desk's order panel names it); and, when it still sends on its own
 * today, at what time, that changes here do not go with it, and the way to stop today's send.
 */
defineProps<{
  name: string
  /** The time it still sends on its own today, in the reader's words. */
  sendsAt?: string
  stopping: boolean
  failed: boolean
}>()
const emit = defineEmits<{ stop: [] }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col gap-2 px-4 pt-3 desk:px-0 desk:pt-0">
    <!-- On a desk the order panel beside already says it, under the favorite's name (owner, 2026-12-12). -->
    <p class="flex items-center gap-1.5 text-sm text-muted desk:hidden">
      <AppIcon name="bookmark" :size="17" filled class="text-brand-text shrink-0" />
      <span class="min-w-0 [overflow-wrap:anywhere]">{{ t('favorites.from', { name }) }}</span>
    </p>
    <div v-if="sendsAt" class="flex flex-col gap-2 rounded-lg bg-chosen p-3 sm:flex-row sm:items-center">
      <p class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="flex items-center gap-1.5 font-semibold text-brand-text">
          <AppIcon name="clock" :size="16" class="shrink-0" />
          {{ t('favorites.sendsTodayAt', { time: sendsAt }) }}
        </span>
        <span class="text-sm text-muted">{{ t('favorites.sendsTodayHint') }}</span>
      </p>
      <AsyncButton
        class="raised pressable min-h-11 shrink-0 rounded-lg border border-key-edge bg-ground px-4 font-semibold text-problem active:bg-tap"
        :busy="stopping"
        :label="t('favorites.stopToday')"
        :busy-label="t('common.saving')"
        @click="emit('stop')"
      />
      <p v-if="failed" class="text-sm font-semibold text-problem" role="alert">{{ t('favorites.failed') }}</p>
    </div>
  </div>
</template>
