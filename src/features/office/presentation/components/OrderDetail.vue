<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'
import { canChangeOrder } from '@core/orderChanges'
import { type IsoDate, summarizeSentOrder } from '@core/ordering'

import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { quantityColumn } from '@/shared/quantityColumn'
import { removalReasonLabel } from '@/shared/removalReason'
import AppIcon from '@/shared/AppIcon.vue'
import type { OfficeOrder } from '../../model'
import { orderFlags, orderNotes, totalIsPartial } from './inbox'
import ChefChanges from './ChefChanges.vue'
import LineEditor, { type EditorLine } from './LineEditor.vue'
import OrderFlags from './OrderFlags.vue'
import { goToLook } from './review'
import SenderContact from './SenderContact.vue'

/**
 * One order as the office reads it, the same on a phone and a desk: where it goes
 * and when, what needs a look, then every line and request with its price and
 * amount. Until the order is delivered, each line opens to change its quantity,
 * price it, or remove it; what the chef ordered stays beside any change.
 */
const props = defineProps<{
  order: OfficeOrder
  deliveryLabel: string
  /** Today in the business's time zone, to tell an order whose delivery day passed while it waited to be confirmed. */
  today: IsoDate | undefined
}>()

const { t, locale } = useI18n()
const format = useFormat()
const editor = ref<InstanceType<typeof LineEditor>>()

const summary = computed(() => summarizeSentOrder(props.order))
const notes = computed(() => orderNotes(props.order))
const flags = computed(() => orderFlags(props.order, props.today))
const lang = computed(() => locale.value as AppLocale)
const editable = computed(() => canChangeOrder(props.order.status))

// Products first, then requests; a request the chef left at zero was never ordered.
const rows = computed<EditorLine[]>(() => [
  ...props.order.lines.map((line) => ({
    target: { kind: 'product' as const, productId: line.productId },
    name: line.name[lang.value],
    unit: line.unit[lang.value],
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    change: line.change,
  })),
  ...props.order.requests
    .filter((request) => request.quantity > 0 || request.change)
    .map((request) => ({
      target: { kind: 'request' as const, requestId: request.id },
      name: request.text,
      quantity: request.quantity,
      unitPrice: request.unitPrice ?? null,
      change: request.change,
    })),
])

const columns = computed(() => `${quantityColumn(rows.value.map((row) => format.quantity(row.quantity)), 3)} minmax(0, 1fr)`)

function rowKey(row: EditorLine): string {
  return row.target.kind === 'product' ? `p-${row.target.productId}` : `r-${row.target.requestId}`
}
</script>

<template>
  <article :aria-labelledby="`order-${order.reference}`">
    <!-- On a desk the order's name stays in view while its lines scroll, so a jump to a line never loses which order it is. -->
    <header
      class="desk:sticky desk:-top-5 desk:z-10 desk:-mx-6 desk:-mt-5 desk:border-b desk:border-line desk:bg-ground desk:px-6 desk:pt-5 desk:pb-3"
    >
      <div>
        <h2 :id="`order-${order.reference}`" class="text-2xl leading-tight font-bold [overflow-wrap:anywhere]">
          {{ order.location.name }}
        </h2>
        <p class="text-muted [overflow-wrap:anywhere]">
          {{ order.location.clientName }}{{ t('order.summary.separator') }}{{ t('office.orderRef', { reference: order.reference }) }}
        </p>
        <SenderContact :order="order" />
        <OrderFlags class="mt-2" :flags="flags" />
        <p v-if="order.deliveredAt" class="tabular mt-1 text-sm text-muted">{{ format.shortDateTime(order.deliveredAt) }}</p>
      </div>
    </header>

    <dl class="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
      <div>
        <dt class="text-xs font-semibold text-muted uppercase">{{ t('office.due') }}</dt>
        <dd class="font-semibold" :class="flags.includes('late') ? 'text-problem' : ''">
          <span class="block">{{ deliveryLabel }}</span>
          <span v-if="order.deliveryTime" class="block"><DeliveryTimeText :time="order.deliveryTime" /></span>
        </dd>
      </div>
      <div>
        <dt class="text-xs font-semibold text-muted uppercase">{{ t('office.productsLabel') }}</dt>
        <dd class="tabular font-semibold">{{ summary.productCount }}</dd>
      </div>
      <!-- In the chef's own words and line breaks, before the lines: it may say where to deliver or what to substitute. -->
      <div v-if="order.note" class="col-span-2">
        <dt class="text-xs font-semibold text-muted uppercase">{{ t('office.chef.note') }}</dt>
        <dd class="max-w-prose font-semibold whitespace-pre-line [overflow-wrap:anywhere]">{{ order.note }}</dd>
      </div>
    </dl>

    <ChefChanges :order="order" />
    <!-- Before the lines, so it is read before Confirm; while the order can change, pressing it goes to the first line without a price. -->
    <component
      :is="editable ? 'button' : 'div'"
      v-if="notes.requests > 0 || notes.unpriced > 0"
      :type="editable ? 'button' : undefined"
      class="mt-4 flex min-h-11 w-full items-center gap-2 rounded-lg bg-waiting-tint px-3 py-2.5 text-left text-sm font-semibold text-waiting"
      :class="editable ? 'pressable cursor-pointer active:opacity-80' : ''"
      :role="editable ? undefined : 'note'"
      @click="editable && goToLook()"
    >
      <span class="min-w-0 flex-1 space-y-2">
        <span v-if="notes.requests > 0" class="flex items-start gap-2">
          <AppIcon name="note" :size="18" class="mt-0.5 shrink-0" />
          <span>{{ t('office.requestsNote') }}</span>
        </span>
        <span v-if="notes.unpriced > 0" class="flex items-start gap-2">
          <AppIcon name="alert" :size="18" class="mt-0.5 shrink-0" />
          <span>{{ t('office.unpricedNote', notes.unpriced) }}</span>
        </span>
      </span>
      <AppIcon v-if="editable" name="chevron-down" :size="20" class="shrink-0" />
    </component>

    <div
      :style="{ gridTemplateColumns: columns }"
      class="mt-5 grid gap-x-3 border-b border-line-strong pr-3 pb-1.5 text-xs font-bold tracking-wide text-muted uppercase"
    >
      <span class="text-right">{{ t('office.lines.quantity') }}</span>
      <span class="flex justify-between gap-3">
        <span>{{ t('office.lines.product') }}</span>
        <span>{{ t('office.lines.amount') }}</span>
      </span>
    </div>
    <ul>
      <!--
        The name gets the full width; unit, price and amount share the line below it.
        A changed quantity shows what the chef ordered under it, crossed out; a removed
        line is crossed out with its reason. The keyboard moves between lines with the arrows.
      -->
      <li v-for="row in rows" :key="rowKey(row)" class="border-b border-line">
        <component
          :is="editable ? 'button' : 'div'"
          :type="editable ? 'button' : undefined"
          :data-line="editable ? '' : undefined"
          :data-needs-look="editable && row.unitPrice === null && row.quantity > 0 ? '' : undefined"
          :style="{ gridTemplateColumns: columns }"
          class="grid w-full items-baseline gap-x-3 py-2.5 pr-3 text-left"
          :class="[
            editable ? 'pressable cursor-pointer rounded-sm hover:bg-well active:bg-well focus-visible:outline-2 focus-visible:-outline-offset-2' : '',
            row.unitPrice === null && row.quantity > 0 ? 'bg-waiting-tint/60' : '',
          ]"
          :aria-label="editable ? t('office.changeLine', { product: row.name }) : undefined"
          @click="editable && editor?.open(row)"
        >
          <span class="tabular text-right">
            <span class="block text-lg font-bold" :class="row.quantity === 0 ? 'text-muted' : 'text-brand-text'">
              {{ format.quantity(row.quantity) }}
            </span>
            <s v-if="row.change" class="block text-sm text-muted">{{ format.quantity(row.change.originalQuantity) }}</s>
          </span>
          <span class="min-w-0">
            <span class="block font-semibold [overflow-wrap:anywhere]" :class="row.quantity === 0 ? 'text-muted line-through' : ''">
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
                class="tabular ml-auto font-semibold"
                :class="row.unitPrice === null ? 'text-waiting' : ''"
              >
                {{ row.unitPrice === null ? t('order.noPrice') : format.money(lineAmount(row.unitPrice, row.quantity)) }}
              </span>
            </span>
            <span v-if="row.change?.reason" class="mt-0.5 block text-sm font-semibold text-problem">
              {{ t('order.changes.removed', { reason: removalReasonLabel(t, row.change.reason) }) }}
            </span>
            <span v-else-if="row.change" class="mt-0.5 block text-sm font-semibold text-waiting">{{ t('order.changes.changed') }}</span>
          </span>
        </component>
      </li>
    </ul>

    <p class="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 pr-3">
      <span class="text-sm whitespace-nowrap text-muted">{{ t('order.summary.products', summary.productCount) }}</span>
      <span class="ml-auto text-right">
        <span class="tabular block text-2xl font-bold">{{ format.money(summary.total) }}</span>
        <span v-if="totalIsPartial(order)" class="block text-sm text-muted">{{ t('office.soFar') }}</span>
      </span>
    </p>
    <LineEditor ref="editor" :order="order" />
  </article>
</template>
