<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { canChangeOrder, canPriceLine } from '@core/orderChanges'
import { type IsoDate, summarizeSentOrder } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { withSubstitutes } from '@/shared/lineOrder'
import { quantityColumn } from '@/shared/quantityColumn'
import type { OfficeOrder } from '../../model'
import type { LineEditing } from '../../model/lines'
import { isSettled, orderFlags } from './inbox'
import CancelAsked from './CancelAsked.vue'
import type { DayMove } from './dayMove'
import type { LookHandling } from './lookHandling'
import type { HistoryRecord } from '@/shared/orderHistory'
import DeliveryDayLine from './DeliveryDayLine.vue'
import DeliveryNotice from './DeliveryNotice.vue'
import DetailLine from './DetailLine.vue'
import LineEditor, { type EditorLine } from './LineEditor.vue'
import OrderEndActions from './OrderEndActions.vue'
import OrderFoot from './OrderFoot.vue'
import OrderFlags from './OrderFlags.vue'
import { endActionOf } from './orderTools'
import SenderContact from './SenderContact.vue'

/**
 * One order as the office reads it, the same on a phone and a desk: where it goes
 * and when, what needs a look, then every line and request with its price and
 * amount. Until the order is delivered, and unless the kitchen asks to cancel it, each
 * line opens to change its quantity, price it, or remove it; what the chef ordered stays
 * beside any change. After delivery a line without a price still opens, to price it.
 */
const props = defineProps<{
  order: OfficeOrder
  deliveryLabel: string
  /** Today in the business's time zone, to tell an order whose delivery day passed while it waited to be confirmed. */
  today: IsoDate | undefined
  dayMove: DayMove
  /** Marking what it needed looked at handled. */
  look: LookHandling
  /** A link to the signature on its invoice. */
  signature?: string
  editing: LineEditing
  /** Its recorded steps, where read. */
  records?: readonly HistoryRecord[]
  /** Its recorded steps are being read: the history waits for them, so no step appears on its own later. */
  historyLoading?: boolean
  /** Void invoice's words ("Void invoice 56"), when its invoice is ready and the person may void it. */
  voidLabel?: string
  /** Each product's photo by its id, when the business shows them; none, and the lines have no photos. */
  photos?: Record<string, string>
  /** Where it stands in the queue of orders to invoice, counted as phones count pages ("4 / 10"). */
  place?: { at: number; total: number }
  /** Its tools (the day, the call, its last action) are in the phone's bottom toolbar, not on the order. */
  toolsInBar?: boolean
  /** What credit memos took off each line, by its id ("8 credited · CM-1"). */
  credits?: Record<string, string>
}>()
const emit = defineEmits<{ move: [day: IsoDate]; cancel: []; correct: []; handled: [] }>()

const { t, locale } = useI18n()
const format = useFormat()
const editor = ref<InstanceType<typeof LineEditor>>()
const contact = useTemplateRef('contact')

const summary = computed(() => summarizeSentOrder(props.order))
const flags = computed(() => orderFlags(props.order, props.today))
const lang = computed(() => locale.value as AppLocale)
/** Once its invoice is issued the order is locked: nothing on it opens, as the server refuses any change. */
/** An invoiced order's lines change only while its invoice is being corrected. */
const open = computed(() => !props.order.invoiced || props.order.correcting !== undefined)
const editable = computed(() => props.editing.allowed && canChangeOrder(props.order) && open.value)
/** Its one last action, on a desk at its end (`endActionOf`); a phone has it under More in its bar. */
const endAction = computed<{ kind: 'void' | 'cancel'; label: string } | undefined>(() => {
  const kind = endActionOf(props.order, { mayVoid: props.voidLabel !== undefined, mayEdit: props.editing.allowed })
  if (kind === 'void') return { kind, label: props.voidLabel ?? '' }
  return kind === 'cancel' ? { kind, label: t('office.businessCancel.confirm') } : undefined
})

// Products first, then requests, each with what is sent instead of it; a request the chef left at zero was never ordered.
const rows = computed<(EditorLine & { id: string; instead?: string; opens: boolean })[]>(() => {
  const all: (EditorLine & { id: string })[] = [
    ...props.order.lines.map((line) => ({
      target: { kind: 'product' as const, productId: line.productId },
      id: line.productId,
      name: line.name[lang.value],
      unit: line.unit[lang.value],
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      change: line.change,
      added: line.added,
    })),
    ...props.order.requests
      .filter((request) => request.quantity > 0 || request.change)
      .map((request) => ({
        target: { kind: 'request' as const, requestId: request.id },
        id: request.id,
        name: request.text,
        quantity: request.quantity,
        unitPrice: request.unitPrice ?? null,
        change: request.change,
        added: request.added,
      })),
  ]
  const names = new Map(all.map((row) => [row.id, row.name]))
  return withSubstitutes(all).map((row) => ({
    ...row,
    instead: row.added?.substitutes && names.get(row.added.substitutes),
    // Before its invoice is issued, a line still without a price opens to price it, even after delivery.
    opens: props.editing.allowed && open.value && (editable.value || canPriceLine(props.order, row)),
  }))
})

/**
 * The quantity column fits the order's longest quantity. From a tablet up it is at least as wide as
 * its heading; on a phone the heading is only read aloud, as the big numbers say what they are, so
 * the product's name and photo get the room.
 */
const columns = computed(() => `max(var(--qty-floor), ${quantityColumn(rows.value.map((row) => format.quantity(row.quantity)), 0)}) minmax(0, 1fr)`)

function rowKey(row: EditorLine): string {
  return row.target.kind === 'product' ? `p-${row.target.productId}` : `r-${row.target.requestId}`
}
</script>

<template>
  <article :aria-labelledby="`order-${order.reference}`" class="[--qty-floor:0rem] sm:[--qty-floor:3rem]">
    <!-- On a desk the order's name stays in view while its lines scroll, so a jump to a line never loses which order it is. -->
    <header
      class="ui-detail-header desk:sticky desk:-top-5 desk:z-10 desk:-mx-6 desk:-mt-5 desk:border-b desk:border-line desk:px-6 desk:pt-5 desk:pb-3 wider:-top-6 wider:-mx-8 wider:-mt-6 wider:px-8 wider:pt-6 wider:pb-4"
    >
      <div>
        <!-- Where it goes, then its number and client on one line, who sent it, and how it stands. -->
        <div class="flex items-start gap-3">
          <h2 :id="`order-${order.reference}`" class="min-w-0 flex-1 text-[1.375rem] leading-tight font-strong tracking-[-0.015em] [overflow-wrap:anywhere]">
            {{ order.location.name }}
          </h2>
          <p v-if="place" class="tabular mt-1 shrink-0 text-sm whitespace-nowrap text-muted">
            <span class="sr-only">{{ t('office.queueSpoken', place) }}</span>
            <span aria-hidden="true">{{ t('office.queueCount', place) }}</span>
          </p>
          <OrderEndActions v-if="!toolsInBar" class="-mt-1 -mr-2" :action="endAction" @void="emit('correct')" @cancel="emit('cancel')" />
        </div>
        <p class="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">
          <span class="tabular">{{ t('office.orderWord') }} {{ order.reference }}</span>{{ t('order.summary.separator') }}{{ order.location.clientName }}
        </p>
        <SenderContact ref="contact" class="mt-1" :order="order" />
        <OrderFlags class="mt-2" :flags="flags" :settled="isSettled(order)" />
      </div>
    </header>

    <DeliveryNotice :order="order" :tools="!toolsInBar" :today="today" :day-move="dayMove" @move="emit('move', $event)" @call="contact?.open()" />
    <!-- The chef's note follows, before the lines: it may say where to deliver or what to substitute. -->
    <DeliveryDayLine :order="order" :delivery-label="deliveryLabel" :late="flags.includes('late')" :today="today" :day-move="dayMove" @move="emit('move', $event)" />
    <div v-if="order.note" class="mt-2 rounded-lg bg-well px-4 py-3 max-sm:px-3 max-sm:py-2">
      <p class="quiet-label">{{ t('office.chef.note') }}</p>
      <p class="mt-0.5 max-w-prose whitespace-pre-line [overflow-wrap:anywhere]">{{ order.note }}</p>
    </div>

    <CancelAsked :order="order" />
    <div
      :style="{ gridTemplateColumns: columns }"
      class="mt-5 max-sm:mt-2 max-sm:pb-0 grid gap-x-3 pr-3 pb-1.5 wider:mt-6 wider:pb-2 quiet-label"
    >
      <span class="text-right"><span class="max-sm:sr-only">{{ t('office.lines.quantity') }}</span></span>
      <span class="flex justify-between gap-3">
        <span>{{ t('office.lines.products', { count: summary.productCount }) }}</span>
        <span>{{ t('office.lines.amount') }}</span>
      </span>
    </div>
    <!-- On a desk the lines sit in the panel itself, a thin line between them; a phone keeps them in their box. -->
    <ul class="ui-line-list mt-2 max-sm:mt-1 desk:overflow-visible desk:rounded-none desk:border-x-0 desk:border-b-0 desk:bg-transparent">
      <!--
        The name gets the full width; unit, price and amount share the line below it.
        A changed quantity shows what the chef ordered under it, crossed out; a removed
        line is crossed out with its reason. The keyboard moves between lines with the arrows.
      -->
      <li v-for="row in rows" :key="rowKey(row)" class="border-b border-line last:border-b-0">
        <DetailLine :row="row" :columns="columns" :photo="photos ? (row.target.kind === 'product' ? (photos[row.target.productId] ?? '') : '') : undefined" @open="editor?.open(row)" />
        <p v-if="credits?.[row.id]" class="pb-2 text-right text-sm font-semibold text-brand-text">{{ credits[row.id] }}</p>
      </li>
    </ul>

    <button
      v-if="editable"
      type="button"
      class="raised pressable ui-outline mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg px-3 font-normal text-brand-text hc:font-semibold desk:min-h-10 desk:font-medium desk:shadow-none desk:text-[0.9375rem]"
      @click="editor?.choose()"
    >
      <AppIcon name="plus" :size="18" />
      <span>{{ t('office.picker.add') }}</span>
    </button>

    <!-- Where its invoice stands with money, read by the screen around it. -->
    <slot name="payment" />

    <OrderFoot :order="order" :records="records" :history-loading="historyLoading" :signature="signature" :look="look" @handled="emit('handled')" />

    <LineEditor ref="editor" :order="order" :editing="editing" :show-photos="photos !== undefined" />
  </article>
</template>
