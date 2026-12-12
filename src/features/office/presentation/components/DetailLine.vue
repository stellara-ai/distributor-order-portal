<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'

import { useFormat } from '@/shared/format'
import LineChangeFlag from '@/shared/LineChangeFlag.vue'
import ProductThumb from '@/shared/ProductThumb.vue'
import type { EditorLine } from './LineEditor.vue'

/**
 * One line of an open order: how many, the product (with its photo where the business shows them),
 * how it is sold, its price and amount, and what changed. A line that may be changed is a button that
 * opens the line editor. With a photo the quantity sits level with the name, not the photo's foot.
 */
defineProps<{
  row: EditorLine & { instead?: string; opens: boolean }
  /** The quantity and product columns, shared by every line so they line up. */
  columns: string
  /** The product's photo; empty for one without; absent when the business shows no photos. */
  photo?: string
}>()
const emit = defineEmits<{ open: [] }>()
const { t } = useI18n()
const format = useFormat()
</script>

<template>
<component
  :is="row.opens ? 'button' : 'div'"
  :type="row.opens ? 'button' : undefined"
  :data-line="row.opens ? '' : undefined"
  :data-needs-look="row.opens && row.unitPrice === null && row.quantity > 0 ? '' : undefined"
  :style="{ gridTemplateColumns: columns }"
  class="grid w-full gap-x-3 px-3 py-3 max-sm:px-2 max-sm:py-2 wider:py-3.5 text-left"
  :class="[
    photo === undefined ? 'items-baseline' : 'items-start',
    row.opens ? 'cursor-pointer rounded-lg transition-colors duration-150 hover:bg-well active:bg-tap focus-visible:outline-2 focus-visible:-outline-offset-2' : '',
    row.unitPrice === null && row.quantity > 0 ? 'bg-waiting-tint/60' : '',
  ]"
  :aria-label="row.opens ? t('office.changeLine', { product: row.name }) : undefined"
  @click="row.opens && emit('open')"
>
  <span class="tabular text-right">
    <span class="block text-lg font-semibold" :class="[row.quantity === 0 ? 'text-muted' : 'text-brand-text', photo === undefined ? '' : 'leading-6']">
      {{ format.quantity(row.quantity) }}
    </span>
    <s v-if="row.change" class="block text-sm text-muted">{{ format.quantity(row.change.originalQuantity) }}</s>
  </span>
  <span class="flex min-w-0 items-start gap-3">
    <ProductThumb v-if="photo !== undefined" :src="photo || undefined" size="lg" />
    <span class="min-w-0 flex-1">
    <span class="block font-medium [overflow-wrap:anywhere] desk:text-[0.9375rem] hc:font-semibold" :class="row.quantity === 0 ? 'text-muted line-through' : ''">
      {{ row.name }}
    </span>
    <span class="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3">
      <span class="text-sm text-muted desk:text-[0.8125rem]">
        <!-- The dot stays with the price when it goes to a second line. -->
        {{ row.unit ?? t('office.notInCatalog') }}
        <span v-if="row.unitPrice !== null" class="whitespace-nowrap">{{ t('order.summary.separator').trim() }} {{ format.money(row.unitPrice) }}</span>
      </span>
      <span
        v-if="row.quantity > 0"
        class="tabular ml-auto font-medium hc:font-semibold"
        :class="row.unitPrice === null ? 'text-waiting' : ''"
      >
        {{ row.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(row.unitPrice, row.quantity)) }}
      </span>
    </span>
    <LineChangeFlag v-if="row.change || row.added" :change="row.change" :added="row.added" :instead="row.instead" class="mt-1" />
    </span>
  </span>
</component>
</template>
