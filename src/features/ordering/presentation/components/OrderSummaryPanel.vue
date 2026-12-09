<script setup lang="ts">
import { lineAmount } from '@core/money'
import { useI18n } from 'vue-i18n'

import AsyncButton from '@/shared/AsyncButton.vue'
import FavoriteButton from './FavoriteButton.vue'
import RemoveButton from './RemoveButton.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import type { OrderInHand } from '../../model'

/**
 * On a desktop, the order beside the list, in place of the bottom bar, with what became
 * of the last send above it.
 */
defineProps<{
  order: OrderInHand
  location?: string
  actionLabel: string
  disabled?: boolean
  busy?: boolean
  hint?: string
  detail?: string
}>()
const emit = defineEmits<{ action: []; clear: []; favorite: []; remove: [id: string] }>()

const { t, locale } = useI18n()
const format = useFormat()
</script>

<template>
  <section class="ui-card overflow-hidden rounded-lg" :aria-label="t('order.summary.title')">
    <slot name="notice" />
    <div class="border-b border-line px-5 py-4">
      <h2 class="text-lg font-bold">
        {{ order.changing ? t('order.change.bar', { reference: order.changing }) : t('order.summary.title') }}
      </h2>
      <p class="text-sm text-muted">
        <span>{{ location }}</span>
      </p>
    </div>
    <div v-if="!order.ready" class="h-24 px-4 py-6" aria-hidden="true">
      <span class="block h-4 w-40 animate-pulse rounded-lg bg-well motion-reduce:animate-none" />
    </div>
    <p v-else-if="order.empty" class="px-5 py-8 text-sm text-muted">{{ t('order.summary.empty') }}</p>
    <ul v-else class="max-h-[50dvh] overflow-y-auto overscroll-contain py-3 pr-[calc(1.25rem-var(--scroll-lane))] pl-5 [scrollbar-gutter:stable]">
      <li v-for="line in order.lines" :key="line.product.id" class="flex items-start gap-3 py-1 text-sm">
        <span class="tabular w-10 shrink-0 text-right font-bold text-brand-text">{{ format.quantity(line.quantity) }}</span>
        <span class="min-w-0 flex-1 break-words">
            {{ displayCase(line.product.name[locale as AppLocale]) }}
            <!-- The unit tells look-alikes apart (a gallon and a half gallon of the same milk). -->
            <span class="block text-sm text-muted">{{ displayCase(line.product.unit[locale as AppLocale]) }}</span>
          </span>
        <span class="tabular shrink-0 text-right" :class="line.product.unitPrice === null ? 'text-muted' : ''">
          {{
            line.product.unitPrice === null
              ? t('order.noPrice')
              : format.money(lineAmount(line.product.unitPrice, line.quantity))
          }}
        </span>
        <RemoveButton v-if="order.removable.includes(line.product.id)" class="-mr-3" :name="displayCase(line.product.name[locale as AppLocale])" @remove="emit('remove', line.product.id)" />
      </li>
      <li v-for="request in order.requests" :key="request.id" class="flex items-center gap-3 text-sm">
        <span class="tabular w-10 shrink-0 text-right font-bold text-brand-text">{{ format.quantity(request.quantity) }}</span>
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ request.text }}</span>
        <span class="shrink-0 text-muted">{{ t('order.request.short') }}</span>
        <RemoveButton v-if="order.removable.includes(request.id)" class="-mr-3" :name="request.text" @remove="emit('remove', request.id)" />
      </li>
    </ul>
    <div class="border-t border-line px-5 pt-4 pb-5" aria-live="polite">
      <div class="flex items-baseline justify-between">
        <span class="text-sm font-semibold text-muted">{{ t('order.summary.products', order.summary.productCount) }}</span>
        <span class="tabular text-2xl font-strong">{{ format.money(order.summary.total) }}</span>
      </div>
      <p v-if="order.summary.unpricedCount > 0" class="mt-1 text-xs text-muted">
        {{ t('order.summary.unpricedNote', order.summary.unpricedCount) }}
      </p>
      <p v-if="hint" class="mt-2 text-sm font-semibold text-problem">{{ hint }}</p>
      <AsyncButton
        class="raised pressable mt-4 flex min-h-13 w-full flex-col items-center justify-center rounded-lg py-1.5 bg-brand px-6 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
        :busy="busy"
        :disabled="disabled || !order.ready"
        :busy-label="actionLabel"
        @click="emit('action')"
      >
        <span class="flex max-w-full flex-col items-center">
          <span>{{ actionLabel }}</span>
          <span v-if="detail" class="block max-w-full text-sm leading-tight font-semibold text-balance [overflow-wrap:anywhere]">{{ detail }}</span>
        </span>
      </AsyncButton>
      <FavoriteButton v-if="order.favorite" class="mt-2 w-full" :saved="order.favorite === 'saved'" @save="emit('favorite')" />
      <button
        v-if="order.clearable"
        type="button"
        class="pressable mt-2 min-h-11 w-full rounded-lg px-4 font-semibold text-problem active:bg-problem-tint"
        @click="emit('clear')"
      >
        {{ t('order.clear.action') }}
      </button>
    </div>
  </section>
</template>
