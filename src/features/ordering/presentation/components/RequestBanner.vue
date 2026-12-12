<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import AppIcon from '@/shared/AppIcon.vue'

/**
 * Asking the office for what was searched, on a desk (owner, 2026-12-12): a quiet strip in the main color under
 * a search's similar products, or alone when there are none. Its button adds the words as a request, as on a phone.
 */
defineProps<{
  query: string
  /** No similar products either: it says so, and what asking does. */
  alone: boolean
  disabled: boolean
}>()
const emit = defineEmits<{ ask: [] }>()
const { t } = useI18n()
</script>

<template>
  <section class="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[0.8125rem] border border-brand-text/15 bg-brand-tint/50 p-[1.125rem]">
    <span class="grid size-11 shrink-0 place-items-center rounded-[0.6875rem] bg-brand-tint text-brand-text" aria-hidden="true">
      <AppIcon name="box" :size="22" />
    </span>
    <div class="min-w-48 flex-1">
      <h3 class="text-[0.9375rem] font-medium">{{ alone ? t('order.request.bannerAlone') : t('order.request.banner') }}</h3>
      <p class="mt-0.5 text-sm leading-snug text-muted">{{ alone ? t('order.request.bannerAloneExplain') : t('order.request.explain') }}</p>
    </div>
    <button
      type="button"
      class="pressable flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-brand-text/45 bg-ground px-4 text-sm font-medium text-brand-text hover:bg-brand-tint focus-visible:ring-3 focus-visible:ring-brand-text/25 focus-visible:outline-none disabled:opacity-60"
      :disabled="disabled"
      :title="t('order.request.ask', { text: query })"
      @click="emit('ask')"
    >
      <AppIcon name="plus" :size="18" />
      {{ t('order.request.product') }}
      <span class="sr-only">{{ t('order.request.ask', { text: query }) }}</span>
    </button>
  </section>
</template>
