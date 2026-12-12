<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * The order panel with nothing in it (owner, 2026-12-12): a quiet placeholder saying no order is in hand and how
 * to start one, the same in the desk's panel and the phone's drawer. `favorites`: the business offers favorites.
 */
defineProps<{ favorites?: boolean }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col items-center px-6 py-8 text-center">
    <span class="grid size-12 place-items-center rounded-full bg-well text-muted" aria-hidden="true">
      <AppIcon name="crate-empty" :size="26" class="-translate-y-1" />
    </span>
    <p class="mt-3 font-semibold text-ink">{{ t('order.summary.empty') }}</p>
    <p class="mt-1 text-sm text-muted">{{ favorites ? t('order.summary.emptyHint') : t('order.summary.emptyHintProducts') }}</p>
  </div>
</template>
