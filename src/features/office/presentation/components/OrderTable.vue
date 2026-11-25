<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { summarizeSentOrder } from '@core/ordering'

import type { IsoDate } from '@core/ordering'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'
import type { OfficeOrder } from '../../model'
import { isLate, isReady, needsPrice, orderFlags, otherFlags, type Sort, type SortKey, totalIsPartial } from './inbox'
import OrderFlags from './OrderFlags.vue'

/**
 * The desk's order table: where each order goes, its number, when it is due, how it
 * stands and what is wrong, its total, and what to do. A new order that is ready shows
 * Invoice; any other new one, a late one included, shows Review, which opens it at what
 * to look at, as does one invoiced without a price; the rest show View. Who sent it,
 * when, its products and its note are in the open order.
 */
const props = defineProps<{
  orders: OfficeOrder[]
  selected: string | undefined
  sort: Sort
  confirming: string | undefined
  deliveryLabel: (date: IsoDate) => string
  /** Today in the business's time zone, to mark orders whose delivery day has passed unconfirmed. */
  today: IsoDate | undefined
  /** True in the views that mix statuses: the Status heading then sorts by it. */
  showStatus: boolean
  /** Under All, a new order says so; elsewhere its button does. */
  showNew: boolean
  /** Without a connection a row's Confirm is off, as the open order's is. */
  online: boolean
  /** "Confirm all" is running: the rows wait for it. */
  batching: boolean
}>()

const emit = defineEmits<{
  select: [reference: string]
  sort: [key: SortKey]
  confirm: [reference: string]
  review: [reference: string]
}>()

const { t } = useI18n()
const format = useFormat()
const { shortText } = useDeliveryTime()

const columns: { key: SortKey; label: () => string; align?: 'right' }[] = [
  { key: 'location', label: () => t('office.columns.location') },
  { key: 'reference', label: () => t('office.columns.reference') },
  { key: 'delivery', label: () => t('office.columns.expected') },
  { key: 'status', label: () => t('office.columns.status') },
  { key: 'total', label: () => t('office.columns.total'), align: 'right' },
]

/** Status sorts only where statuses mix. */
function sorts(key: SortKey): boolean {
  return key !== 'status' || props.showStatus
}

function flagsOf(order: OfficeOrder) {
  return props.showNew ? orderFlags(order, props.today) : otherFlags(order, props.today)
}

function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
  if (props.sort.key !== key) return 'none'
  return props.sort.direction === 'asc' ? 'ascending' : 'descending'
}

// Where the table is wider than its room, the buttons stay at the right edge and the rest scrolls under them.
const pinned = 'sticky right-0'
// A dotted line under a heading says it sorts, as it says elsewhere that a word can be pressed; it takes no room of its own.
const sortButton =
  'pressable inline-flex min-h-11 items-center gap-1 rounded-lg text-left leading-tight quiet-label decoration-dotted decoration-edge underline-offset-4 hover:text-ink hover:underline hc:underline active:bg-well'
</script>

<template>
  <table class="w-full border-separate border-spacing-0 text-[0.9375rem]">
    <thead class="sticky top-0 z-10 bg-chosen">
      <tr class="[&>th]:border-b [&>th]:border-line-strong">
        <th
          v-for="column in columns"
          :key="column.key"
          scope="col"
          class="px-2 font-normal max-wide:px-1.5"
          :class="column.align === 'right' ? 'text-right' : 'text-left'"
          :aria-sort="sorts(column.key) ? ariaSort(column.key) : undefined"
        >
          <button
            v-if="sorts(column.key)"
            type="button"
            :class="sortButton"
            :aria-label="t('office.sortBy', { column: column.label() })"
            @click="emit('sort', column.key)"
          >
            <span>{{ column.label() }}</span>
            <AppIcon v-if="sort.key === column.key" :name="sort.direction === 'asc' ? 'arrow-up' : 'arrow-down'" :size="14" class="text-ink" />
          </button>
          <span v-else class="quiet-label">{{ column.label() }}</span>
        </th>
        <th scope="col" :class="pinned" class="bg-chosen px-2 max-wide:px-1.5"><span class="sr-only">{{ t('office.columns.action') }}</span></th>
      </tr>
    </thead>
    <tbody>
      <!-- The open order is tinted, with a mark on its left edge, and has a thin brand outline in high contrast; moving by keyboard draws a thicker one round the whole row (the focused button covers only the first cell). The cells draw it, so the pinned one carries on the same line; the transparent outline is for forced colours, which drop shadows. -->
      <tr
        v-for="order in orders"
        :key="order.reference"
        class="group cursor-pointer [&>td]:border-b [&>td]:border-line has-[.olist-row-open:focus-visible]:row-edge has-[.olist-row-open:focus-visible]:[--row-edge:2px] has-[.olist-row-open:focus-visible]:[--row-edge-color:var(--brand-text)]"
        :class="order.reference === selected ? 'ui-chosen-row [&>td]:border-transparent [&>td]:bg-brand-tint hc:row-edge' : 'hover:bg-well'"
        :aria-selected="order.reference === selected"
        @click="emit('select', order.reference)"
      >
        <!-- The width the other columns leave, so long names end in "…" instead of making the row taller. -->
        <td class="w-full max-w-0 min-w-38 px-2 py-2 max-wide:px-1.5">
          <button
            type="button"
            class="olist-row-open block min-h-11 w-full text-left focus-visible:outline-none"
            :data-reference="order.reference"
            @click.stop="emit('select', order.reference)"
          >
            <!-- The location may take two lines, so names that differ only at the end stay apart; the client takes one. -->
            <span
              class="line-clamp-2 leading-snug [overflow-wrap:anywhere]"
              :class="order.status === 'sent' ? 'font-strong' : 'font-semibold'"
              :title="order.location.name"
            >
              {{ order.location.name }}
            </span>
            <span class="block truncate text-sm text-muted" :title="order.location.clientName">{{ order.location.clientName }}</span>
          </button>
        </td>
        <td class="tabular px-2 py-2 max-wide:px-1.5 whitespace-nowrap">{{ t('office.number', { reference: order.reference }) }}</td>
        <td class="px-2 py-2 max-wide:px-1.5 whitespace-nowrap">
          <span class="block" :class="isLate(order, today) ? 'text-problem' : ''">{{ deliveryLabel(order.deliveryDate) }}</span>
          <span v-if="order.deliveryTime" class="block text-sm text-muted">{{ shortText(order.deliveryTime) }}</span>
        </td>
        <td class="px-2 py-2 max-wide:px-1.5">
          <OrderFlags class="min-w-22 wide:min-w-42 widest:min-w-72" :flags="flagsOf(order)" note-icon>
            <span v-if="order.deliveredAt" class="tabular block text-xs text-muted wide:whitespace-nowrap">{{ format.dateTime(order.deliveredAt) }}</span>
          </OrderFlags>
        </td>
        <!-- A total that leaves out an unpriced product or request says it is partial. -->
        <td class="tabular px-2 py-2 max-wide:px-1.5 text-right font-figure whitespace-nowrap">
          <!-- A canceled order's total is not money coming in. -->
          <span class="block" :class="order.status === 'canceled' ? 'font-normal text-muted line-through' : ''">{{ format.money(summarizeSentOrder(order).total) }}</span>
          <span v-if="totalIsPartial(order) && order.status !== 'canceled'" class="block text-sm font-normal text-muted">{{ t('office.partial') }}</span>
        </td>
        <!-- Invoice and Review are outlined, so they are not read as one more flag; View, which only opens the order, is words alone. -->
        <td
          :class="[pinned, order.reference === selected ? 'bg-brand-tint' : 'bg-chosen group-hover:bg-well']"
          class="px-2 py-2 max-wide:px-1.5 text-right"
        >
          <button
            v-if="isReady(order, today)"
            type="button"
            class="pressable inline-flex min-h-11 min-w-24 max-wide:min-w-18 max-wide:px-1 items-center justify-center gap-0.5 rounded-lg border border-brand-edge bg-chosen px-2 text-sm font-normal hc:font-semibold text-brand-text active:bg-brand-tint disabled:opacity-60"
            :disabled="confirming === order.reference || batching || !online"
            :aria-label="`${t('office.confirmShort')}: ${order.location.name}`"
            @click.stop="emit('confirm', order.reference)"
          >
            {{ confirming === order.reference ? t('office.confirming') : t('office.confirmShort') }}
            <AppIcon name="chevron-right" :size="16" class="shrink-0 max-wide:hidden" />
          </button>
          <button
            v-else-if="order.status === 'sent' || needsPrice(order)"
            type="button"
            class="pressable inline-flex min-h-11 min-w-24 max-wide:min-w-18 max-wide:px-1 items-center justify-center gap-0.5 rounded-lg border border-waiting-edge bg-chosen px-2 text-sm font-normal hc:font-semibold text-waiting active:bg-waiting-tint"
            :aria-label="`${t('office.review')}: ${order.location.name}`"
            @click.stop="emit('review', order.reference)"
          >
            {{ t('office.review') }}
            <AppIcon name="chevron-right" :size="16" class="shrink-0 max-wide:hidden" />
          </button>
          <button
            v-else
            type="button"
            class="pressable inline-flex min-h-11 min-w-24 max-wide:min-w-18 max-wide:px-1 items-center justify-center gap-0.5 rounded-lg px-2 text-sm font-normal text-muted hc:font-semibold"
            :aria-label="`${t('office.view')}: ${order.location.name}`"
            @click.stop="emit('select', order.reference)"
          >
            {{ t('office.view') }}
            <AppIcon name="chevron-right" :size="16" class="shrink-0 max-wide:hidden" />
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
