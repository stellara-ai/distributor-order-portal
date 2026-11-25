<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'
import { canChangeOrder, canPriceLine } from '@core/orderChanges'
import { type IsoDate, summarizeSentOrder } from '@core/ordering'

import AppIcon from '@/shared/AppIcon.vue'
import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { withSubstitutes } from '@/shared/lineOrder'
import { quantityColumn } from '@/shared/quantityColumn'
import LineChangeFlag from '@/shared/LineChangeFlag.vue'
import type { OfficeOrder } from '../../model'
import type { LineEditing } from '../../model/lines'
import { orderFlags } from './inbox'
import CancelAsked from './CancelAsked.vue'
import ChefChanges from './ChefChanges.vue'
import type { DayMove } from './dayMove'
import DeliveryRecords from '@/shared/DeliveryRecords.vue'
import DeliveryNotice from './DeliveryNotice.vue'
import LineEditor, { type EditorLine } from './LineEditor.vue'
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
  /** The screen's title already says the order's number. */
  numberInTitle?: boolean
}>()
const emit = defineEmits<{ move: [day: IsoDate] }>()

const { t, locale } = useI18n()
const format = useFormat()
const editor = ref<InstanceType<typeof LineEditor>>()
const contact = useTemplateRef('contact')

const summary = computed(() => summarizeSentOrder(props.order))
const flags = computed(() => orderFlags(props.order, props.today))
const lang = computed(() => locale.value as AppLocale)
// Once its invoice is issued, a change is a correction of the invoice, not of the order.
const editable = computed(() => canChangeOrder(props.order) && !props.order.invoiced)
/** Signed on paper, and its photo forgotten. */
const photoMissing = computed(() => props.order.signed?.some((record) => record.outcome === 'signed_on_paper' && !record.hasPhoto) ?? false)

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
    // After delivery only a line still without a price opens, to price it.
    opens: editable.value || (!props.order.invoiced && canPriceLine(props.order, row)),
  }))
})

const columns = computed(() => `${quantityColumn(rows.value.map((row) => format.quantity(row.quantity)), 3)} minmax(0, 1fr)`)

function rowKey(row: EditorLine): string {
  return row.target.kind === 'product' ? `p-${row.target.productId}` : `r-${row.target.requestId}`
}
</script>

<template>
  <article :aria-labelledby="`order-${order.reference}`">
    <!-- On a desk the order's name stays in view while its lines scroll, so a jump to a line never loses which order it is. -->
    <header
      class="ui-detail-header desk:sticky desk:-top-5 desk:z-10 desk:-mx-6 desk:-mt-5 desk:border-b desk:border-line desk:px-6 desk:pt-5 desk:pb-3 wider:-top-6 wider:-mx-8 wider:-mt-6 wider:px-8 wider:pt-6 wider:pb-4"
    >
      <div>
        <h2 :id="`order-${order.reference}`" class="text-2xl leading-tight font-strong [overflow-wrap:anywhere] wider:text-[1.75rem]">
          {{ order.location.name }}
        </h2>
        <p class="mb-0.5 text-muted wider:mt-0.5 wider:mb-1.5 [overflow-wrap:anywhere]">
          {{ order.location.clientName }}<template v-if="!numberInTitle">{{ t('order.summary.separator') }}<span class="font-strong whitespace-nowrap text-ink">{{ t('office.orderRef', { reference: order.reference }) }}</span></template>
        </p>
        <SenderContact ref="contact" :order="order" />
        <OrderFlags class="mt-2" :flags="flags" />
        <p v-if="order.deliveredAt" class="tabular mt-1 text-sm text-muted">{{ t('office.deliveredOn', { time: format.dateTime(order.deliveredAt) }) }}</p>
      </div>
    </header>

    <DeliveryNotice :order="order" :today="today" :day-move="dayMove" @move="emit('move', $event)" @call="contact?.open()" />
    <dl class="mt-4 grid grid-cols-2 gap-y-3 rounded-lg bg-well p-4 max-sm:mt-2 max-sm:px-3 max-sm:py-2">
      <div>
        <dt class="quiet-label">{{ t('office.due') }}</dt>
        <dd class="mt-0.5 text-lg leading-snug font-semibold" :class="flags.includes('late') ? 'text-problem' : ''">
          <span class="block">{{ deliveryLabel }}</span>
          <span v-if="order.deliveryTime" class="block"><DeliveryTimeText :time="order.deliveryTime" /></span>
        </dd>
      </div>
      <div class="border-l border-line-strong pl-5">
        <dt class="quiet-label">{{ t('office.productsLabel') }}</dt>
        <dd class="tabular mt-0.5 text-lg leading-snug font-semibold">{{ summary.productCount }}</dd>
      </div>
      <!-- In the chef's own words and line breaks, before the lines: it may say where to deliver or what to substitute. -->
      <div v-if="order.note" class="col-span-2 border-t border-line-strong pt-3">
        <dt class="quiet-label">{{ t('office.chef.note') }}</dt>
        <dd class="mt-0.5 max-w-prose whitespace-pre-line [overflow-wrap:anywhere]">{{ order.note }}</dd>
      </div>
    </dl>

    <CancelAsked :order="order" />
    <DeliveryRecords v-if="order.signed" class="mt-4" :records="order.signed" :signature="signature" :new-name="order.newSigner" />
    <RouterLink
      v-if="photoMissing"
      :to="{ name: 'office-photo', params: { reference: order.reference } }"
      class="pressable mt-2 flex min-h-11 w-full items-center justify-center rounded-lg border border-key-edge bg-key px-3 font-normal active:bg-tap hc:font-semibold"
    >
      {{ t('signing.addPhoto') }}
    </RouterLink>
    <ChefChanges :order="order" />
    <div
      :style="{ gridTemplateColumns: columns }"
      class="mt-5 max-sm:mt-2 max-sm:pb-0 grid gap-x-3 pr-3 pb-1.5 wider:mt-6 wider:pb-2 quiet-label"
    >
      <span class="text-right">{{ t('office.lines.quantity') }}</span>
      <span class="flex justify-between gap-3">
        <span>{{ t('office.lines.product') }}</span>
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
        <component
          :is="row.opens ? 'button' : 'div'"
          :type="row.opens ? 'button' : undefined"
          :data-line="row.opens ? '' : undefined"
          :data-needs-look="row.opens && row.unitPrice === null && row.quantity > 0 ? '' : undefined"
          :style="{ gridTemplateColumns: columns }"
          class="grid w-full items-baseline gap-x-3 px-3 py-3 max-sm:px-2 max-sm:py-2 wider:py-3.5 text-left"
          :class="[
            row.opens ? 'cursor-pointer rounded-lg transition-colors duration-150 hover:bg-well active:bg-tap focus-visible:outline-2 focus-visible:-outline-offset-2' : '',
            row.unitPrice === null && row.quantity > 0 ? 'bg-waiting-tint/60' : '',
          ]"
          :aria-label="row.opens ? t('office.changeLine', { product: row.name }) : undefined"
          @click="row.opens && editor?.open(row)"
        >
          <span class="tabular text-right">
            <span class="block text-lg font-semibold" :class="row.quantity === 0 ? 'text-muted' : 'text-brand-text'">
              {{ format.quantity(row.quantity) }}
            </span>
            <s v-if="row.change" class="block text-sm text-muted">{{ format.quantity(row.change.originalQuantity) }}</s>
          </span>
          <span class="min-w-0">
            <span class="block font-figure [overflow-wrap:anywhere]" :class="row.quantity === 0 ? 'text-muted line-through' : ''">
              {{ row.name }}
            </span>
            <span class="flex flex-wrap items-baseline justify-between gap-x-3">
              <span class="text-sm text-muted">
                <!-- The dot stays with the price when it goes to a second line. -->
                {{ row.unit ?? t('office.notInCatalog') }}
                <span v-if="row.unitPrice !== null" class="whitespace-nowrap">{{ t('order.summary.separator').trim() }} {{ format.money(row.unitPrice) }}</span>
              </span>
              <span
                v-if="row.quantity > 0"
                class="tabular ml-auto font-figure"
                :class="row.unitPrice === null ? 'text-waiting' : ''"
              >
                {{ row.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(row.unitPrice, row.quantity)) }}
              </span>
            </span>
            <LineChangeFlag v-if="row.change || row.added" :change="row.change" :added="row.added" :instead="row.instead" class="mt-1" />
          </span>
        </component>
      </li>
    </ul>

    <button
      v-if="editable"
      type="button"
      class="pressable mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-key-edge bg-key px-3 font-normal hc:font-semibold active:bg-tap"
      @click="editor?.choose()"
    >
      <AppIcon name="plus" :size="20" />
      <span>{{ t('office.picker.add') }}</span>
    </button>

    <LineEditor ref="editor" :order="order" :editing="editing" />
  </article>
</template>
