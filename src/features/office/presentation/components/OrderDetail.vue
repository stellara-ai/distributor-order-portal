<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'
import { canChangeOrder, canPriceLine } from '@core/orderChanges'
import { type IsoDate, summarizeSentOrder } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { withSubstitutes } from '@/shared/lineOrder'
import { quantityColumn } from '@/shared/quantityColumn'
import type { OfficeOrder } from '../../model'
import type { LineEditing } from '../../model/lines'
import { orderFlags } from './inbox'
import CancelAsked from './CancelAsked.vue'
import type { DayMove } from './dayMove'
import type { HistoryRecord } from '@/shared/orderHistory'
import DeliveryNotice from './DeliveryNotice.vue'
import DetailLine from './DetailLine.vue'
import LineEditor, { type EditorLine } from './LineEditor.vue'
import OrderFoot from './OrderFoot.vue'
import OrderFlags from './OrderFlags.vue'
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
  /** A link to the signature on its invoice. */
  signature?: string
  editing: LineEditing
  /** Its recorded steps, where read. */
  records?: readonly HistoryRecord[]
  /** Its recorded steps are being read: the history waits for them, so no step appears on its own later. */
  historyLoading?: boolean
  /** The person may correct its issued invoice: its number, when it has one. */
  correctable?: string
  /** Each product's photo by its id, when the business shows them; none, and the lines have no photos. */
  photos?: Record<string, string>
  /** Where it stands in the queue of orders to invoice, counted as phones count pages ("4 / 10"). */
  place?: { at: number; total: number }
}>()
const emit = defineEmits<{ move: [day: IsoDate]; cancel: []; correct: [] }>()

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
/** The business may cancel an order itself, an invoiced one too (its invoice is voided); one the customer asked to cancel is answered above instead. */
const cancelable = computed(() => props.editing.allowed && props.order.status !== 'canceled' && !cancelAsked(props.order))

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
        <!-- The number first, above where it goes: the one thing to say on the phone. Never in the top bar, beside its icons. -->
        <p class="tabular mb-0.5 leading-tight"><span class="text-sm text-faint">{{ t('office.orderWord') }}</span> <span class="font-strong text-ink">{{ order.reference }}</span></p>
        <div class="flex items-start gap-3">
          <h2 :id="`order-${order.reference}`" class="min-w-0 flex-1 text-2xl leading-tight font-strong [overflow-wrap:anywhere] wider:text-[1.75rem]">
            {{ order.location.name }}
          </h2>
          <p v-if="place" class="tabular mt-1.5 shrink-0 text-sm font-semibold text-muted">
            <span class="sr-only">{{ t('office.queueSpoken', place) }}</span>
            <span aria-hidden="true">{{ t('office.queueCount', place) }}</span>
          </p>
        </div>
        <p class="mb-0.5 text-muted wider:mt-0.5 wider:mb-1.5 [overflow-wrap:anywhere]">
          {{ order.location.clientName }}
        </p>
        <SenderContact ref="contact" :order="order" />
        <OrderFlags class="mt-2" :flags="flags" />
      </div>
    </header>

    <DeliveryNotice :order="order" :today="today" :day-move="dayMove" @move="emit('move', $event)" @call="contact?.open()" />
    <p v-if="order.correcting" class="mt-3 rounded-lg bg-waiting-tint px-3 py-2 [overflow-wrap:anywhere]" role="status">
      <span class="font-semibold text-waiting">{{ t('office.correction.banner', { number: order.correcting.number }) }}</span>
      <span class="text-muted">{{ t('order.summary.separator') }}{{ order.correcting.reason }}</span>
    </p>
    <!-- One line, as on the client's screen: when it goes, red when late. The chef's note follows, before the lines: it may say where to deliver or what to substitute. -->
    <p class="mt-4 text-base max-sm:mt-2">
      <span class="text-muted">{{ t('order.timeline.delivery') }}</span>{{ ' ' }}<span class="font-semibold" :class="flags.includes('late') ? 'text-problem' : ''">{{ deliveryLabel }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}<DeliveryTimeText :time="order.deliveryTime" /></template></span>
    </p>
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
    <ul class="ui-line-list mt-2 max-sm:mt-1">
      <!--
        The name gets the full width; unit, price and amount share the line below it.
        A changed quantity shows what the chef ordered under it, crossed out; a removed
        line is crossed out with its reason. The keyboard moves between lines with the arrows.
      -->
      <li v-for="row in rows" :key="rowKey(row)" class="border-b border-line last:border-b-0">
        <DetailLine :row="row" :columns="columns" :photo="photos ? (row.target.kind === 'product' ? (photos[row.target.productId] ?? '') : '') : undefined" @open="editor?.open(row)" />
      </li>
    </ul>

    <button
      v-if="editable"
      type="button"
      class="raised pressable mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-normal hc:font-semibold active:bg-tap"
      @click="editor?.choose()"
    >
      <AppIcon name="plus" :size="20" />
      <span>{{ t('office.picker.add') }}</span>
    </button>

    <button v-if="correctable && !order.correcting" type="button" class="pressable mt-3 min-h-11 w-full rounded-lg font-semibold text-brand-text active:bg-tap" @click="emit('correct')">
      {{ t('office.correction.open', { number: correctable }) }}
    </button>
    <button v-if="cancelable" type="button" class="pressable mt-1 min-h-11 w-full rounded-lg font-semibold text-problem active:bg-problem-tint" @click="emit('cancel')">
      {{ t('office.businessCancel.confirm') }}
    </button>

    <OrderFoot :order="order" :records="records" :history-loading="historyLoading" :signature="signature" />

    <LineEditor ref="editor" :order="order" :editing="editing" :show-photos="photos !== undefined" />
  </article>
</template>
