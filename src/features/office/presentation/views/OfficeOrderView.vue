<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRoute, useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import SettlingBar from '@/shared/SettlingBar.vue'
import SkeletonShapes from '@/shared/SkeletonShapes.vue'
import SwipePager from '@/shared/SwipePager.vue'
import { useShownAfter } from '@/shared/useShownAfter'
import { useDesk } from '@/shared/useDesk'
import { filterIn, filterOrders, isLate, sortOrders } from '../components/inbox'
import InvoicePrinting from './InvoicePrinting.vue'
import OfficeLayout from './OfficeLayout.vue'
import CancelOrderSheet from '../components/CancelOrderSheet.vue'
import CorrectInvoiceSheet from '../components/CorrectInvoiceSheet.vue'
import OrderActions from '../components/OrderActions.vue'
import OrderTotal from '../components/OrderTotal.vue'
import OrderDetail from '../components/OrderDetail.vue'
import { useLinePhotos, useOrderHistoryQuery, useSignatureQuery } from '../../data/queries'
import { useInvoice } from './useInvoice'
import { useHeldOrders } from './useHeldOrders'
import { useInvoiceCorrection } from './useInvoiceCorrection'
import { useLineEditing } from './useLineEditing'
import { useOffice } from './useOffice'
import { useOrderFinder } from './useOrderFinder'
import type { CorrectionMethod } from '@core/order'
import { queryOf } from '@core/orderSearch'
import FilteredStrip from '../components/FilteredStrip.vue'

/**
 * One order on a phone or tablet, opened from All orders, with Confirm under the thumb.
 * Confirming opens the next order waiting, in the list's order, or goes back to the
 * list when none is left. A swipe turns to the next order in the list it was opened from, or back,
 * as pages turn. A desk opens it beside the table.
 */
const props = defineProps<{ reference: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const route = useRoute()
const office = useOffice()
const desk = useDesk()

/** The view of All orders this order was opened from: back, and the next order, keep it. */
const view = computed(() => filterIn(route.query))
/** Opened from a search, the search goes with it: the swipe turns through what it found, and back returns to it. */
const finder = useOrderFinder(() => office.today.value)
const searched = computed(() => view.value === 'all' && finder.asking.value)
const searchQuery = computed(() => (view.value === 'all' ? queryOf(finder.search.value) : {}))
const list = computed(() => ({ name: 'office-all', query: { ...(view.value ? { view: view.value } : {}), ...searchQuery.value, order: props.reference } }))

watch(desk, (wide) => wide && router.replace({ name: 'office-inbox', query: { order: props.reference, ...(view.value ? { view: view.value } : {}), ...searchQuery.value } }), {
  immediate: true,
})

const order = computed(() => office.all.value.find((item) => item.reference === props.reference) ?? finder.orders.value.find((item) => item.reference === props.reference))
const editing = useLineEditing(order)
const invoice = useInvoice(order)
const steps = useOrderHistoryQuery(order)
const signature = useSignatureQuery(computed(() => order.value?.signed?.filter((record) => record.signaturePath).at(-1)?.signaturePath))

/**
 * The list it was opened from, as that list shows it: where this order stands, and its neighbours. An
 * order just invoiced keeps its place until the person leaves, so the swipe goes on from it.
 */
const listed = useHeldOrders(
  () =>
    view.value === 'all'
      ? finder.orders.value
      : sortOrders(filterOrders(office.all.value, view.value ?? 'all', office.today.value), { key: 'work', direction: 'asc' }, locale.value as AppLocale, office.today.value),
  // The office's own copy wins over a search's, which may be older.
  () => [...finder.orders.value, ...office.all.value],
  () => `${view.value ?? ''}|${JSON.stringify(searchQuery.value)}`,
)
/** Where this order stands in what was found ("3 of 7"), and the next page of it as the swipe nears its end. */
const at = computed(() => listed.value.findIndex((item) => item.reference === props.reference))
watch(at, (index) => {
  if (view.value === 'all' && index >= listed.value.length - 3 && finder.found.hasNextPage.value && !finder.found.isFetching.value) void finder.found.fetchNextPage()
})
/** Off the search: this order stays, and the swipe turns through every order. */
const leaveSearch = () => void router.replace({ name: 'office-order', params: { reference: props.reference }, query: { view: 'all' } })
/** What a swipe turns through: that list, or this order alone once it is no longer in it (just invoiced from Ready). */
const pages = computed(() => (listed.value.some((item) => item.reference === props.reference) ? listed.value : order.value ? [order.value] : []))

/** While an order slides in, its buttons wait: they act on the order that comes to rest. */
const turning = ref(false)

/** A turn settled on another order: it is the one on screen now, and the way back leads to it. */
function show(reference: string) {
  void router.replace({ name: 'office-order', params: { reference }, query: route.query })
}

/** Invoiced, the order stays on screen with its time to undo; the person swipes on when ready (owner, 2026-12-03). */
function confirm(reference: string) {
  void office.confirmOne(reference)
}
/** While the orders load, the bottom bar shows grey shapes where the total and the main button will be. */
const barLoading = useShownAfter(() => office.region.value.state === 'loading')
/** Each product's photo beside its line, unless the business turned them off. */
const photos = useLinePhotos()

const cancelSheet = useTemplateRef('cancelSheet')
// Correcting its invoice: the sheet asks why (and how, when the business asks each time); the order goes back to be invoiced, and stays on screen.
const correction = useInvoiceCorrection()
const correctSheet = useTemplateRef('correctSheet')
/** The invoice's number, when it is ready and the person may correct it. */
const correctable = computed(() => (office.may.value.invoice && invoice.state.value?.kind === 'ready' ? invoice.state.value.number : undefined))
/** Void invoice, where the person may invoice: pressable once the order is invoiced, a placeholder before. */
const voiding = computed(() =>
  office.may.value.invoice && order.value ? { label: correction.label(correctable.value), on: correctable.value !== undefined && order.value.correcting === undefined } : undefined,
)
async function correctIt(reason: string, method: CorrectionMethod, cancel: boolean) {
  if (order.value && (await correction.correct(order.value, reason, method, cancel))) correctSheet.value?.close()
}
async function cancelIt(reason: string) {
  if (order.value && (await office.cancelOrder(order.value, reason))) cancelSheet.value?.close()
}
</script>

<template>
  <OfficeLayout :title="t('office.orderRef', { reference })" :back="list" title-hidden>
    <template v-if="invoice.state.value?.kind === 'ready'" #actions>
      <InvoicePrinting :key="reference" :reference="reference" :number="invoice.state.value.number" :url="invoice.state.value.url" icon />
    </template>
    <div class="mx-auto max-w-3xl px-4 py-4 max-sm:px-2 max-sm:py-2 @max-[22rem]/app:px-3">
      <AsyncRegion :region="office.region.value" shape="detail" @retry="office.retry">
      <FilteredStrip v-if="order && searched" :asked="[finder.search.value.words ? t('find.wordsChip', { words: finder.search.value.words }) : '', ...finder.chips.value.map((chip) => chip.label)].filter(Boolean).join(t('order.summary.separator'))" :at="at" :of="finder.matches.value" @leave="leaveSearch" />
      <SwipePager v-if="order" class="-mx-1" :items="pages" :key-of="(item) => item.reference" :current="reference" @change="show" @turning="turning = $event">
        <template #default="{ item, active }">
          <OrderDetail
            :photos="photos"
            class="ui-card rounded-lg p-5 max-sm:p-3 @max-[22rem]/app:p-4"
            :order="item"
            :delivery-label="office.deliveryLabel(item.deliveryDate)"
            :today="office.today.value"
            :day-move="office.dayMove.value"
            :signature="active ? signature.data.value : undefined"
            :records="active ? (steps.data.value ?? undefined) : undefined"
            :history-loading="!active || steps.isPending.value"
            :editing="editing"
            @move="active && office.moveDay(item, $event)"
            @cancel="active && cancelSheet?.open()"
            :voiding="active ? voiding : office.may.value.invoice ? { label: correction.label(), on: false } : undefined"
            @correct="active && correctSheet?.open()"
          />
        </template>
      </SwipePager>
      <p v-if="!order" class="py-10 text-center text-muted">{{ t('office.notFound') }}</p>
      </AsyncRegion>
    </div>

    <template v-if="order" #bar>
      <SettlingBar :moving="turning">
        <!-- The total above the actions, on every order, so the bar keeps one layout as orders are swiped. -->
        <OrderTotal :order="order" />
        <OrderActions
          :order="order"
          :late="isLate(order, office.today.value)"
          :may="office.may.value"
          :confirming="office.confirming.value === order.reference"
          :disabled="!office.online.value || turning"
          :answering="office.answering.value"
          :answer-failed="office.answerFailed.value" :answer-refused="office.answerRefused.value"
          :undoing="office.undoing.value"
          :invoice="invoice.state.value"
          :view="view"
          @confirm="confirm(order.reference)"
          @answer="office.answerCancel(order, $event)"
          @undo="office.undo({ references: [order.reference], label: office.orderLabel(order) })"
          @retry-invoice="invoice.retry"
        />
      </SettlingBar>
    </template>
    <template v-else-if="barLoading" #bar>
      <SkeletonShapes shape="bar" />
    </template>
    <CancelOrderSheet v-if="order" ref="cancelSheet" :reference="order.reference" :busy="office.cancelling.value" :error="office.cancelFailed.value ? t('office.businessCancel.failed') : undefined" @cancel="cancelIt" />
    <CorrectInvoiceSheet
      v-if="order && correctable"
      ref="correctSheet"
      :number="correctable"
      :method="correction.method.value"
      :busy="correction.correctingBusy.value"
      :error="correction.correctFailed.value ? t('office.correction.failed') : undefined"
      @correct="correctIt"
    />
  </OfficeLayout>
</template>
