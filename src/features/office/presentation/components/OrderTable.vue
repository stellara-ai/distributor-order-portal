<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { summarizeSentOrder } from '@core/ordering'

import type { IsoDate } from '@core/ordering'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import type { OfficeOrder } from '../../model'
import { isLate, isReady, isSettled, listFlags, needsPrice, type Sort, type SortKey, totalIsPartial } from './inbox'
import OrderFlags from './OrderFlags.vue'
import PaymentStatus from './PaymentStatus.vue'

/**
 * The desk's order table: where each order goes, its number, its invoice's number (not in Ready, where none is issued), when it is due, how it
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
  /** Without a connection a row's Confirm is off, as the open order's is. */
  online: boolean
  /** "Confirm all" is running: the rows wait for it. */
  batching: boolean
  /** The person may invoice: each ready row has its Invoice button. */
  mayInvoice: boolean
  /** The Invoice column, with each order's invoice number; Status then leaves out Invoiced. */
  showInvoice: boolean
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

const allColumns: { key: SortKey; label: () => string; align?: 'right' }[] = [
  { key: 'location', label: () => t('office.columns.location') },
  { key: 'reference', label: () => t('office.columns.reference') },
  { key: 'invoice', label: () => t('office.columns.invoice') },
  { key: 'delivery', label: () => t('office.columns.expected') },
  { key: 'status', label: () => t('office.columns.status') },
  { key: 'total', label: () => t('office.columns.total'), align: 'right' },
]
const columns = computed(() => allColumns.filter(({ key }) => key !== 'invoice' || props.showInvoice))

/** Status sorts only where statuses mix. */
function sorts(key: SortKey): boolean {
  return key !== 'status' || props.showStatus
}

/** Every order says where it stands, in every view, as on the phone. */
function flagsOf(order: OfficeOrder) {
  return listFlags(order, props.today, props.showInvoice)
}

function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
  if (props.sort.key !== key) return 'none'
  return props.sort.direction === 'asc' ? 'ascending' : 'descending'
}

// Where the table is wider than its room, the buttons stay at the right edge and the rest scrolls under them.
const pinned = 'sticky right-0'
// A dotted line under a heading says it sorts, as it says elsewhere that a word can be pressed; it takes no room of its own.
const sortButton =
  'pressable inline-flex min-h-11 items-center gap-1 rounded-lg text-left leading-tight whitespace-nowrap quiet-label font-medium decoration-dotted decoration-edge underline-offset-4 hover:text-ink hover:underline hc:underline active:bg-well'
</script>

<template>
  <table class="w-full border-separate border-spacing-0 text-sm">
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
          <span v-else class="quiet-label font-medium">{{ column.label() }}</span>
        </th>
        <th scope="col" :class="pinned" class="bg-chosen px-2 max-wide:px-1.5"><span class="sr-only">{{ t('office.columns.action') }}</span></th>
      </tr>
    </thead>
    <tbody>
      <!-- The open order is tinted, with a mark on its left edge, and has a thin brand outline in high contrast. The arrow keys open the row they reach, so that fill is the keyboard's mark too: no outline round it. The cells draw the high-contrast one, so the pinned cell carries on the same line. -->
      <tr
        v-for="order in orders"
        :key="order.reference"
        class="group cursor-pointer transition-colors duration-150 ease-out motion-reduce:transition-none [&>td]:border-b [&>td]:border-line"
        :class="order.reference === selected ? 'ui-chosen-row [&>td]:border-transparent [&>td]:bg-brand-tint hc:row-edge' : 'hover:bg-well'"
        :aria-selected="order.reference === selected"
        @click="emit('select', order.reference)"
      >
        <!-- The width the other columns leave, so long names end in "…" instead of making the row taller. -->
        <td class="w-full max-w-0 min-w-38 px-2 py-1.5 max-wide:px-1.5">
          <button
            type="button"
            class="olist-row-open block min-h-11 w-full text-left focus-visible:outline-none"
            :data-reference="order.reference"
            @click.stop="emit('select', order.reference)"
          >
            <!-- The location may take two lines, so names that differ only at the end stay apart; the client takes one. -->
            <span
              class="line-clamp-2 leading-snug font-medium [overflow-wrap:anywhere] hc:font-semibold"
              :title="order.location.name"
            >
              {{ order.location.name }}
            </span>
            <span class="mt-0.5 block truncate text-xs text-muted" :title="order.location.clientName">{{ order.location.clientName }}</span>
          </button>
        </td>
        <td class="tabular px-2 py-1.5 max-wide:px-1.5 whitespace-nowrap">{{ order.reference }}</td>
        <!-- An order not invoiced yet, or being corrected, has a dash, so the column reads as empty on purpose. -->
        <td v-if="showInvoice" class="tabular px-2 py-1.5 max-wide:px-1.5 whitespace-nowrap">
          <template v-if="order.invoiceNumber">{{ order.invoiceNumber }}<PaymentStatus v-if="order.payment" class="block text-sm" :payment="order.payment" short /></template>
          <span v-else class="text-muted" :aria-label="t('office.noInvoice')">{{ t('office.noInvoiceMark') }}</span>
        </td>
        <td class="px-2 py-1.5 max-wide:px-1.5 whitespace-nowrap">
          <span class="block" :class="isLate(order, today) ? 'text-problem' : ''">{{ deliveryLabel(order.deliveryDate) }}</span>
          <span v-if="order.deliveryTime" class="block text-xs text-muted">{{ shortText(order.deliveryTime) }}</span>
        </td>
        <td class="px-2 py-1.5 max-wide:px-1.5">
          <OrderFlags class="min-w-22 wide:min-w-42 widest:min-w-72" :flags="flagsOf(order)" :settled="isSettled(order)" note-icon>
            <span v-if="order.deliveredAt" class="tabular block text-xs text-muted wide:whitespace-nowrap">{{ format.dateTime(order.deliveredAt) }}</span>
          </OrderFlags>
        </td>
        <!-- A total that leaves out an unpriced product or request says it is partial. -->
        <td class="tabular px-2 py-1.5 max-wide:px-1.5 text-right font-medium whitespace-nowrap hc:font-semibold">
          <!-- A canceled order's total is not money coming in. -->
          <span class="block" :class="order.status === 'canceled' ? 'font-normal text-muted line-through' : ''">{{ format.money(summarizeSentOrder(order).total) }}</span>
          <span v-if="totalIsPartial(order) && order.status !== 'canceled'" class="block text-xs font-normal text-muted">{{ t('office.partial') }}</span>
        </td>
        <!-- Invoice and Review are words in their color with an arrow, no edge, so a column of them stays quiet; the open order's Invoice is the strong one. View, which only opens the order, is grey. -->
        <td
          :class="[pinned, order.reference === selected ? 'bg-brand-tint' : 'bg-chosen group-hover:bg-well']"
          class="px-2 py-1.5 max-wide:px-1.5 text-right"
        >
          <!-- As wide as its widest words (Invoice or Invoicing…): the button can shrink to nothing inside, and the table would then draw it over the total. -->
          <AsyncButton
            v-if="mayInvoice && isReady(order, today)"
            class="w-max inline-flex min-h-11 items-center justify-end gap-1 rounded-md px-2 max-wide:px-1 text-sm font-medium transition-colors duration-150 ease-out motion-reduce:transition-none text-brand-text hover:bg-brand-tint active:bg-brand-tint hc:font-semibold disabled:opacity-60"
            :busy="confirming === order.reference"
            :disabled="batching || !online"
            :busy-label="t('office.confirming')"
            :aria-label="`${t('office.confirmShort')}: ${order.location.name}`"
            @click.stop="emit('confirm', order.reference)"
          >
            {{ t('office.confirmShort') }}
            <AppIcon name="chevron-right" :size="15" class="shrink-0 max-wide:hidden" />
          </AsyncButton>
          <button
            v-else-if="order.status === 'sent' || needsPrice(order)"
            type="button"
            class="inline-flex min-h-11 items-center justify-end gap-1 rounded-md px-2 max-wide:px-1 text-sm font-medium transition-colors duration-150 ease-out motion-reduce:transition-none text-waiting hover:bg-waiting-tint active:bg-waiting-tint hc:font-semibold"
            :aria-label="`${t('office.review')}: ${order.location.name}`"
            @click.stop="emit('review', order.reference)"
          >
            {{ t('office.review') }}
            <AppIcon name="chevron-right" :size="15" class="shrink-0 max-wide:hidden" />
          </button>
          <button
            v-else
            type="button"
            class="inline-flex min-h-11 items-center justify-end gap-1 rounded-md px-2 max-wide:px-1 text-sm font-medium transition-colors duration-150 ease-out motion-reduce:transition-none text-muted hover:bg-well hover:text-ink active:bg-tap hc:font-semibold"
            :aria-label="`${t('office.view')}: ${order.location.name}`"
            @click.stop="emit('select', order.reference)"
          >
            {{ t('office.view') }}
            <AppIcon name="chevron-right" :size="15" class="shrink-0 max-wide:hidden" />
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
