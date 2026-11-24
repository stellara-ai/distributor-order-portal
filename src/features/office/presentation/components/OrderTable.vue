<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { summarizeSentOrder } from '@core/ordering'

import type { IsoDate } from '@core/ordering'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'
import type { OfficeOrder } from '../../model'
import { isLate, isReady, needsPrice, otherFlags, type Sort, type SortKey, totalIsPartial } from './inbox'
import OrderFlags from './OrderFlags.vue'

/**
 * The desk's order table: one row per order, sortable by any column. The last
 * column is what to do: a new order that is ready shows Confirm; any other new one, a
 * late one included, shows Review, which opens it at what to look at, as does one
 * invoiced without a price. New is never said: its button says it.
 */
const props = defineProps<{
  orders: OfficeOrder[]
  selected: string | undefined
  sort: Sort
  confirming: string | undefined
  deliveryLabel: (date: IsoDate) => string
  /** Today in the business's time zone, to mark orders whose delivery day has passed unconfirmed. */
  today: IsoDate | undefined
  /** True in the views that mix statuses: the Notes heading then sorts by it. */
  showStatus: boolean
  /** Without a connection a row's Confirm is off, as the open order's is. */
  online: boolean
  /** "Confirm all" is running: the rows wait for it. */
  batching: boolean
  /** Under Confirmed and All: a Delivered column, on a wide screen. */
  showDelivered: boolean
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

// Below 80rem of width (about 1300 points at standard text) Placed, Delivered and the product count go: the open order shows them.
const narrowHidden = 'max-wide:hidden'
// The Delivered column needs a little more width still (90rem, about 1440 points).
const widerHidden = 'max-wider:hidden'

/**
 * Placed and Products need a wide screen (80rem: about 1300 points at standard
 * text), Delivered a little more (90rem, about 1440), and only under Confirmed and
 * All, the views with delivered orders.
 */
const columns = computed<{ key: SortKey; label: () => string; align?: 'right'; hideBelow?: string }[]>(() => [
  { key: 'location', label: () => t('office.columns.location') },
  { key: 'placed', label: () => t('office.columns.placed'), hideBelow: narrowHidden },
  { key: 'delivery', label: () => t('office.columns.due') },
  ...(props.showDelivered ? [{ key: 'delivered' as const, label: () => t('office.columns.delivered'), hideBelow: widerHidden }] : []),
  { key: 'products', label: () => t('office.columns.products'), align: 'right', hideBelow: narrowHidden },
  { key: 'total', label: () => t('office.columns.total'), align: 'right' },
])

function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
  if (props.sort.key !== key) return 'none'
  return props.sort.direction === 'asc' ? 'ascending' : 'descending'
}

// Where the table is wider than its room, the buttons stay at the right edge and the rest scrolls under them.
const pinned = 'sticky right-0'
// A pinned cell covers its part of the row's outline, so it draws that part itself: thin for the open row, thick with the keyboard on it.
const pinnedOutline =
  'shadow-[inset_0_1px_var(--brand-text),inset_0_-1px_var(--brand-text),inset_-1px_0_var(--brand-text)] group-has-[.olist-row-open:focus-visible]:shadow-[inset_0_2px_var(--brand-text),inset_0_-2px_var(--brand-text),inset_-2px_0_var(--brand-text)]'

const sortButton =
  'pressable inline-flex min-h-11 items-center gap-1 rounded-md text-xs font-bold tracking-wide text-muted uppercase active:bg-well'
</script>

<template>
  <table class="w-full border-collapse text-[0.9375rem]">
    <thead class="sticky top-0 z-10 bg-ground">
      <tr class="border-b border-line-strong">
        <th
          v-for="column in columns"
          :key="column.key"
          scope="col"
          class="px-2 font-normal"
          :class="[column.align === 'right' ? 'text-right' : 'text-left', column.hideBelow ?? '']"
          :aria-sort="ariaSort(column.key)"
        >
          <button
            type="button"
            :class="sortButton"
            :aria-label="t('office.sortBy', { column: column.label() })"
            @click="emit('sort', column.key)"
          >
            <span>{{ column.label() }}</span>
            <AppIcon v-if="sort.key === column.key" :name="sort.direction === 'asc' ? 'arrow-up' : 'arrow-down'" :size="14" class="text-ink" />
          </button>
        </th>
        <!-- Where statuses mix, the flags start with the status, and the heading sorts by it. -->
        <th scope="col" class="px-2 text-left text-xs font-bold tracking-wide text-muted uppercase" :aria-sort="showStatus ? ariaSort('status') : undefined">
          <button
            v-if="showStatus"
            type="button"
            :class="sortButton"
            :aria-label="t('office.sortBy', { column: t('office.columns.status') })"
            @click="emit('sort', 'status')"
          >
            <span>{{ t('office.columns.notes') }}</span>
            <AppIcon v-if="sort.key === 'status'" :name="sort.direction === 'asc' ? 'arrow-up' : 'arrow-down'" :size="14" class="text-ink" />
          </button>
          <template v-else>{{ t('office.columns.notes') }}</template>
        </th>
        <th scope="col" :class="pinned" class="bg-ground px-2"><span class="sr-only">{{ t('office.columns.action') }}</span></th>
      </tr>
    </thead>
    <tbody>
      <!-- The open order has a thin brand outline; moving by keyboard draws a thicker one round the whole row (the focused button covers only the first cell). -->
      <tr
        v-for="order in orders"
        :key="order.reference"
        class="group cursor-pointer border-b border-line has-[.olist-row-open:focus-visible]:outline-2 has-[.olist-row-open:focus-visible]:-outline-offset-2 has-[.olist-row-open:focus-visible]:outline-brand-text"
        :class="order.reference === selected ? 'bg-brand-tint outline-1 -outline-offset-1 outline-brand-text' : 'hover:bg-well'"
        :aria-selected="order.reference === selected"
        @click="emit('select', order.reference)"
      >
        <!-- The width the other columns leave, so long names end in "…" instead of making the row taller. -->
        <td class="w-full max-w-0 min-w-36 px-2 py-2">
          <button
            type="button"
            class="olist-row-open block min-h-11 w-full text-left focus-visible:outline-none"
            :data-reference="order.reference"
            @click.stop="emit('select', order.reference)"
          >
            <!-- The location may take two lines, so names that differ only at the end stay apart; client and sender take one. -->
            <span
              class="line-clamp-2 leading-snug [overflow-wrap:anywhere]"
              :class="order.status === 'sent' ? 'font-bold' : 'font-semibold'"
              :title="order.location.name"
            >
              {{ order.location.name }}
            </span>
            <span class="block truncate text-sm text-muted" :title="`${order.location.clientName}${t('order.summary.separator')}${order.placedBy.name}`">
              {{ order.location.clientName }}{{ t('order.summary.separator') }}{{ order.placedBy.name }}
            </span>
          </button>
        </td>
        <!-- Dates stack over their times, so the wide-screen columns stay narrow. -->
        <td class="tabular px-2 py-2 text-sm whitespace-nowrap" :class="narrowHidden">
          <span class="block">{{ format.dateAndTime(order.sentAt).date }}</span>
          <span class="block text-muted">{{ format.dateAndTime(order.sentAt).time }}</span>
        </td>
        <td class="px-2 py-2 whitespace-nowrap">
          <span class="block" :class="isLate(order, today) ? 'text-problem' : ''">{{ deliveryLabel(order.deliveryDate) }}</span>
          <span v-if="order.deliveryTime" class="block text-sm text-muted">{{ shortText(order.deliveryTime) }}</span>
        </td>
        <td v-if="showDelivered" class="tabular px-2 py-2 text-sm whitespace-nowrap" :class="widerHidden">
          <template v-if="order.deliveredAt">
            <span class="block">{{ format.dateAndTime(order.deliveredAt).date }}</span>
            <span class="block text-muted">{{ format.dateAndTime(order.deliveredAt).time }}</span>
          </template>
        </td>
        <td class="tabular px-2 py-2 text-right" :class="narrowHidden">{{ summarizeSentOrder(order).productCount }}</td>
        <!-- A total that leaves out an unpriced product or request says "so far". -->
        <td class="tabular px-2 py-2 text-right font-semibold whitespace-nowrap">
          <!-- A canceled order's total is not money coming in. -->
          <span class="block" :class="order.status === 'canceled' ? 'font-normal text-muted line-through' : ''">{{ format.money(summarizeSentOrder(order).total) }}</span>
          <span v-if="totalIsPartial(order) && order.status !== 'canceled'" class="block text-sm font-normal text-muted">{{ t('office.soFar') }}</span>
        </td>
        <td class="px-2 py-2">
          <!-- The extra room of a wide screen goes here before the location, so more flags fit on one line. -->
          <OrderFlags class="wide:min-w-42 widest:min-w-72" :flags="otherFlags(order, today)" />
          <span v-if="order.deliveredAt" class="tabular mt-0.5 block text-xs text-muted wide:whitespace-nowrap" :class="showDelivered ? 'wider:hidden' : ''">
            {{ format.dateTime(order.deliveredAt) }}
          </span>
        </td>
        <!-- Confirm and Review share one width (the longer word, "Confirmar"), so the column keeps a straight edge; colour tells them apart. -->
        <td
          :class="[pinned, order.reference === selected ? ['bg-brand-tint', pinnedOutline] : 'bg-ground group-hover:bg-well']"
          class="px-2 py-2 text-right"
        >
          <button
            v-if="isReady(order, today)"
            type="button"
            class="pressable min-h-11 min-w-24 rounded-lg border border-brand bg-ground px-3 text-sm font-bold text-brand-text active:bg-brand-tint disabled:opacity-60"
            :disabled="confirming === order.reference || batching || !online"
            :aria-label="`${t('office.confirmShort')}: ${order.location.name}`"
            @click.stop="emit('confirm', order.reference)"
          >
            {{ confirming === order.reference ? t('office.confirming') : t('office.confirmShort') }}
          </button>
          <button
            v-else-if="order.status === 'sent' || needsPrice(order)"
            type="button"
            class="pressable min-h-11 min-w-24 rounded-lg border border-waiting bg-ground px-3 text-sm font-bold text-waiting hover:bg-waiting-tint active:bg-waiting-tint"
            :aria-label="`${t('office.review')}: ${order.location.name}`"
            @click.stop="emit('review', order.reference)"
          >
            {{ t('office.review') }}
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
