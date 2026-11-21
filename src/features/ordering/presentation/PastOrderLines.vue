<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'
import { summarizeOrder } from '@core/ordering'

import { useFormat } from '@/app/format'
import type { AppLocale } from '@/app/i18n'
import type { PastOrder } from '../model'

/** What a past order held: each product with its quantity and amount, requests, and the total. */
const props = defineProps<{ order: PastOrder }>()

const { t, locale } = useI18n()
const format = useFormat()
const lang = computed(() => locale.value as AppLocale)
const summary = computed(() => summarizeOrder(props.order.lines))
</script>

<template>
  <!-- In a panel of fixed height the products scroll and the total stays in view. -->
  <div class="flex min-h-0 flex-col">
    <ul class="min-h-0 overflow-y-auto overscroll-contain">
      <li
        v-for="line in order.lines"
        :key="line.productId"
        class="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 border-b border-line py-2 last:border-0"
      >
        <span class="tabular text-right font-bold text-brand-text">{{ format.quantity(line.quantity) }}</span>
        <span class="min-w-0">
          <span class="block font-semibold [overflow-wrap:anywhere]">{{ line.name[lang] }}</span>
          <span class="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span class="text-muted">{{ line.unit[lang] }}</span>
            <span class="tabular ml-auto" :class="line.unitPrice === null ? 'text-muted' : ''">
              {{ line.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(line.unitPrice, line.quantity)) }}
            </span>
          </span>
        </span>
      </li>
      <li
        v-for="request in order.requests.filter((item) => item.quantity > 0)"
        :key="request.id"
        class="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 border-b border-line py-2 last:border-0"
      >
        <span class="tabular text-right font-bold text-brand-text">{{ format.quantity(request.quantity) }}</span>
        <span class="min-w-0">
          <span class="block font-semibold [overflow-wrap:anywhere]">{{ request.text }}</span>
          <span class="block text-sm text-muted">{{ t('order.request.notPriced') }}</span>
        </span>
      </li>
    </ul>
    <p class="mt-2 flex shrink-0 items-baseline justify-between gap-3 border-t border-line-strong pt-2">
      <span class="text-sm text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
      <span class="tabular text-xl font-bold">{{ format.money(summary.total) }}</span>
    </p>
  </div>
</template>
