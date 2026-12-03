<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CorrectionMethod } from '@core/order'
import type { IsoDate } from '@core/ordering'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import SettlingBar from '@/shared/SettlingBar.vue'
import SkeletonShapes from '@/shared/SkeletonShapes.vue'
import SwipePager from '@/shared/SwipePager.vue'
import { useShownAfter } from '@/shared/useShownAfter'
import { awaitingInvoice, filterOrders, isLate, sortOrders } from '../components/inbox'
import InvoicePrinting from './InvoicePrinting.vue'
import OfficeLayout from './OfficeLayout.vue'
import CancelOrderSheet from '../components/CancelOrderSheet.vue'
import CorrectInvoiceSheet from '../components/CorrectInvoiceSheet.vue'
import OrderActions from '../components/OrderActions.vue'
import OrderTotal from '../components/OrderTotal.vue'
import OrderDetail from '../components/OrderDetail.vue'
import type { OfficeOrder } from '../../model'
import { useLineEditing } from './useLineEditing'
import { useLinePhotos } from '../../data/queries'
import { useHeldOrders } from './useHeldOrders'
import { useOffice } from './useOffice'
import { useOrderTools } from './useOrderTools'

/**
 * The phone: the orders to invoice, one at a time, in the same order of work as the desk table;
 * Invoice sits under the thumb. An order invoiced stays on screen with its time to undo; a swipe
 * left goes to the next order, and a swipe right back to the one before; the queue ends at its last
 * order. All orders is one tap away.
 */
const { t, locale } = useI18n()
const office = useOffice()
const readyCount = computed(() => filterOrders(office.all.value, 'ready', office.today.value).length)
/** All orders opens on those ready to invoice when there are some, where Invoice all is. */
const allOrders = computed(() => ({ name: 'office-all', query: readyCount.value > 0 ? { view: 'ready' } : {} }))

// Every order waiting to be invoiced, ready or not: the queue goes through them one at a time. One just
// invoiced keeps its place while the person is here, with its time to undo; they swipe on themselves.
const queue = useHeldOrders(
  () => sortOrders(office.all.value.filter(awaitingInvoice), { key: 'work', direction: 'asc' }, locale.value as AppLocale, office.today.value),
  () => office.all.value,
)

/** The order on screen, and where it stood: once confirmed it leaves the queue, and the one after it takes its place. */
const shown = ref<string>()
const lastIndex = ref(0)
const current = computed(
  () => queue.value.find((order) => order.reference === shown.value) ?? queue.value[Math.min(lastIndex.value, queue.value.length - 1)],
)
const index = computed(() => (current.value ? queue.value.indexOf(current.value) : -1))
watch(index, (at) => {
  if (at >= 0) lastIndex.value = at
})
const editing = useLineEditing(current)
// Its invoice, history, Void invoice and Cancel order, as on the order's own page.
const tools = useOrderTools(current, office)
const { invoice, steps, signature, correction, correctable } = tools
const cancelSheet = useTemplateRef('cancelSheet')
const correctSheet = useTemplateRef('correctSheet')
async function correctIt(reason: string, method: CorrectionMethod, cancel: boolean) {
  if (await tools.voidIt(reason, method, cancel)) correctSheet.value?.close()
}
async function cancelIt(reason: string) {
  if (await tools.cancelIt(reason)) cancelSheet.value?.close()
}

/** While an order slides in, Invoice waits: it acts on the order that comes to rest. */
const turning = ref(false)
/** A swipe heads for another order: it is the one on screen now. The page stays where it is: nothing else moves while it turns. */
function show(reference: string) {
  shown.value = reference
}

/** Invoiced, the order stays on screen; the person swipes to the next when ready. */
function confirmNext() {
  if (current.value) void office.confirmOne(current.value.reference)
}

/** With its new day the order takes its new place, and the next one fills the screen from the top. */
async function moveDay(order: OfficeOrder, day: IsoDate) {
  if (await office.moveDay(order, day)) window.scrollTo({ top: 0 })
}
/** While the orders load, the bottom bar shows grey shapes where the total and the main button will be. */
const barLoading = useShownAfter(() => office.region.value.state === 'loading')
/** Each product's photo beside its line, unless the business turned them off. */
const photos = useLinePhotos()
</script>

<template>
  <OfficeLayout :title="t('office.title')">
    <template #actions>
      <InvoicePrinting v-if="current && invoice.state.value?.kind === 'ready'" :key="current.reference" :reference="current.reference" :number="invoice.state.value.number" :url="invoice.state.value.url" icon />
      <RouterLink
        :to="allOrders"
        class="pressable flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold active:bg-bar-press"
        :aria-label="t('office.allOrders')"
      >
        {{ t('office.allShort') }}
      </RouterLink>
    </template>

    <div class="mx-auto max-w-3xl px-4 py-5 max-sm:px-2 max-sm:py-2 @max-[22rem]/app:px-3">
      <AsyncRegion :region="office.region.value" shape="detail" @retry="office.retry">
        <h2 class="sr-only">{{ t('office.nextToConfirm') }}</h2>
        <!-- Swiped between as pages turn; the queue ends at its last order. -->
        <SwipePager
          v-if="current"
          class="-mx-1"
          :items="queue"
          :key-of="(order) => order.reference"
          :current="current.reference"
          @change="show"
          @turning="turning = $event"
        >
          <template #default="{ item, active }">
            <OrderDetail
              :photos="photos"
              class="ui-card rounded-lg p-5 max-sm:p-3 @max-[22rem]/app:p-4"
              :order="item"
              :delivery-label="office.deliveryLabel(item.deliveryDate)"
              :today="office.today.value"
              :day-move="office.dayMove.value"
              :editing="editing"
              :place="{ at: queue.indexOf(item) + 1, total: queue.length }"
              :signature="active ? signature.data.value : undefined"
              :records="active ? (steps.data.value ?? undefined) : undefined"
              :history-loading="!active || steps.isPending.value"
              :voiding="active ? tools.voiding.value : tools.voidingAside.value"
              @move="active && moveDay(item, $event)"
              @cancel="active && cancelSheet?.open()"
              @correct="active && correctSheet?.open()"
            />
          </template>
        </SwipePager>
        <div v-if="!current" class="py-12 text-center">
          <span class="mx-auto flex size-14 items-center justify-center rounded-lg bg-ok-tint text-ok">
            <AppIcon name="check" :size="30" />
          </span>
          <p class="mt-4 text-lg font-semibold">{{ t('office.allCaughtUp') }}</p>
          <RouterLink
            :to="{ name: 'office-all' }"
            class="raised pressable mt-5 inline-flex min-h-12 items-center rounded-lg border border-key-edge bg-key px-5 font-normal hc:font-semibold active:bg-tap"
          >
            {{ t('office.allOrders') }}
          </RouterLink>
        </div>
      </AsyncRegion>
    </div>

    <template v-if="current" #bar>
      <SettlingBar :moving="turning">
        <OrderTotal :order="current" />
        <OrderActions
          :order="current"
          :late="isLate(current, office.today.value)"
          :may="office.may.value"
          :confirming="office.confirming.value === current.reference"
          :disabled="!office.online.value || turning"
          :answering="office.answering.value"
          :answer-failed="office.answerFailed.value" :answer-refused="office.answerRefused.value"
          :undoing="office.undoing.value"
          :invoice="invoice.state.value"
          @confirm="confirmNext"
          @retry-invoice="invoice.retry"
          @answer="office.answerCancel(current, $event)"
          @undo="office.undo({ references: [current.reference], label: office.orderLabel(current) })"
        />
      </SettlingBar>
    </template>
    <template v-else-if="barLoading" #bar>
      <SkeletonShapes shape="bar" />
    </template>
    <CancelOrderSheet v-if="current" ref="cancelSheet" :reference="current.reference" :busy="office.cancelling.value" :error="office.cancelFailed.value ? t('office.businessCancel.failed') : undefined" @cancel="cancelIt" />
    <CorrectInvoiceSheet
      v-if="current && correctable"
      ref="correctSheet"
      :number="correctable"
      :method="correction.method.value"
      :busy="correction.correctingBusy.value"
      :error="correction.correctFailed.value ? t('office.correction.failed') : undefined"
      @correct="correctIt"
    />
  </OfficeLayout>
</template>
