<script setup lang="ts">
import { lineAmount } from '@core/money'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { useOrder } from '../views/useOrder'

/**
 * On a desktop, the order beside the list, in place of the bottom bar, with what became
 * of the last send above it. Compact leaves
 * out the products, for a screen that shows another panel above it.
 */
defineProps<{ actionLabel: string; disabled?: boolean; busy?: boolean; hint?: string; detail?: string; compact?: boolean }>()
const emit = defineEmits<{ action: [] }>()

const { t, locale } = useI18n()
const format = useFormat()
const order = useOrder()
</script>

<template>
  <section class="rounded-xl border border-line-strong bg-ground" :aria-label="t('order.summary.title')">
    <slot name="notice" />
    <div class="border-b border-line px-4 py-3">
      <h2 class="text-lg font-bold">
        {{ order.change.value ? t('order.change.bar', { reference: order.change.value.reference }) : t('order.summary.title') }}
      </h2>
      <p class="text-sm text-muted">
        <span>{{ order.location.value?.name }}</span>
      </p>
    </div>
    <div v-if="!order.ready.value" class="h-24 px-4 py-6" aria-hidden="true">
      <span class="block h-4 w-40 animate-pulse rounded bg-well motion-reduce:animate-none" />
    </div>
    <p v-else-if="order.isEmpty.value && !compact" class="px-4 py-6 text-sm text-muted">{{ t('order.summary.empty') }}</p>
    <ul v-else-if="!compact" class="max-h-[50dvh] overflow-y-auto overscroll-contain px-4 py-2">
      <li v-for="line in order.lines.value" :key="line.product.id" class="flex gap-3 py-1.5 text-sm">
        <span class="tabular w-10 shrink-0 text-right font-bold text-brand-text">{{ format.quantity(line.quantity) }}</span>
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ line.product.name[locale as AppLocale] }}</span>
        <span class="tabular shrink-0 text-right" :class="line.product.unitPrice === null ? 'text-muted' : ''">
          {{
            line.product.unitPrice === null
              ? t('order.noPrice')
              : format.money(lineAmount(line.product.unitPrice, line.quantity))
          }}
        </span>
      </li>
      <li v-for="request in order.orderedRequests.value" :key="request.id" class="flex gap-3 py-1.5 text-sm">
        <span class="tabular w-10 shrink-0 text-right font-bold text-brand-text">{{ format.quantity(request.quantity) }}</span>
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ request.text }}</span>
        <span class="shrink-0 text-muted">{{ t('order.request.short') }}</span>
      </li>
    </ul>
    <div class="border-t border-line px-4 py-3" aria-live="polite">
      <div class="flex items-baseline justify-between">
        <span class="text-sm font-semibold text-muted">{{ t('order.summary.products', order.summary.value.productCount) }}</span>
        <span class="tabular text-2xl font-bold">{{ format.money(order.summary.value.total) }}</span>
      </div>
      <p v-if="order.summary.value.unpricedCount > 0" class="mt-1 text-xs text-muted">
        {{ t('order.summary.unpricedNote', order.summary.value.unpricedCount) }}
      </p>
      <p v-if="hint" class="mt-2 text-sm font-semibold text-problem">{{ hint }}</p>
      <button
        type="button"
        class="pressable mt-3 flex min-h-13 w-full flex-col items-center justify-center rounded-xl py-1.5 bg-brand px-6 text-lg font-bold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
        :disabled="disabled || busy || !order.ready.value"
        :aria-busy="busy"
        @click="emit('action')"
      >
        <span>{{ actionLabel }}</span>
        <span v-if="detail" class="block max-w-full truncate text-sm leading-tight font-semibold">{{ detail }}</span>
      </button>
    </div>
  </section>
</template>
