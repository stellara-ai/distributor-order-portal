<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import { useRoute, useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import StepArrows from '@/shared/StepArrows.vue'
import { useSwipeNav } from '@/shared/swipe'
import { useDesk } from '@/shared/useDesk'
import { filterIn, filterOrders, isLate, nextToConfirm, sortOrders } from '../components/inbox'
import InvoicePrinting from './InvoicePrinting.vue'
import OfficeLayout from './OfficeLayout.vue'
import OrderActions from '../components/OrderActions.vue'
import OrderTotal from '../components/OrderTotal.vue'
import OrderDetail from '../components/OrderDetail.vue'
import { useOrderHistoryQuery, useSignatureQuery } from '../../data/queries'
import { useInvoice } from './useInvoice'
import { useLineEditing } from './useLineEditing'
import { useOffice } from './useOffice'

/**
 * One order on a phone or tablet, opened from All orders, with Confirm under the thumb.
 * Confirming opens the next order waiting, in the list's order, or goes back to the
 * list when none is left. The arrows at the top, or a swipe, step through the list it was opened
 * from, in the list's order. A desk opens it beside the table.
 */
const props = defineProps<{ reference: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const route = useRoute()
const office = useOffice()
const desk = useDesk()

/** The view of All orders this order was opened from: back, and the next order, keep it. */
const view = computed(() => filterIn(route.query))
const list = computed(() => ({ name: 'office-all', query: { ...(view.value ? { view: view.value } : {}), order: props.reference } }))

watch(desk, (wide) => wide && router.replace({ name: 'office-inbox', query: { order: props.reference, ...(view.value ? { view: view.value } : {}) } }), {
  immediate: true,
})

const order = computed(() => office.all.value.find((item) => item.reference === props.reference))
const editing = useLineEditing(order)
const invoice = useInvoice(order)
const steps = useOrderHistoryQuery(order)
const signature = useSignatureQuery(computed(() => order.value?.signed?.filter((record) => record.signaturePath).at(-1)?.signaturePath))

/** The list it was opened from, as that list shows it: where this order stands, and its neighbours. */
const listed = computed(() =>
  sortOrders(filterOrders(office.all.value, view.value ?? 'all', office.today.value), { key: 'work', direction: 'asc' }, locale.value as AppLocale, office.today.value),
)
const index = computed(() => listed.value.findIndex((item) => item.reference === props.reference))
const direction = ref<'next' | 'previous'>('next')
const canStep = (by: 1 | -1) => index.value >= 0 && index.value + by >= 0 && index.value + by < listed.value.length

function step(by: 1 | -1) {
  const neighbour = canStep(by) ? listed.value[index.value + by] : undefined
  if (!neighbour) return
  direction.value = by === 1 ? 'next' : 'previous'
  void router.replace({ name: 'office-order', params: { reference: neighbour.reference }, query: route.query })
}
useSwipeNav(useTemplateRef('swipeArea'), { next: () => step(1), previous: () => step(-1), canNext: () => canStep(1), canPrevious: () => canStep(-1) })

async function confirm(reference: string) {
  // Worked out before the list refreshes, so "next" is next in the list as it was shown.
  const listed = sortOrders(office.all.value, { key: 'work', direction: 'asc' }, locale.value as AppLocale, office.today.value)
  const next = nextToConfirm(listed, reference)
  const ok = await office.confirmOne(reference)
  if (!ok || reference !== props.reference) return
  if (next) router.replace({ name: 'office-order', params: { reference: next.reference }, query: route.query })
  else router.push(list.value)
}
</script>

<template>
  <OfficeLayout :title="t('office.orderRef', { reference })" :back="list">
    <template v-if="invoice.state.value?.kind === 'ready'" #actions>
      <InvoicePrinting :key="reference" :reference="reference" :number="invoice.state.value.number" :url="invoice.state.value.url" icon />
    </template>
    <div class="mx-auto max-w-3xl px-4 py-4 max-sm:px-2 max-sm:py-2 @max-[22rem]/app:px-3">
      <AsyncRegion :region="office.region.value" shape="detail" @retry="office.retry">
      <StepArrows
        v-if="order && index >= 0 && listed.length > 1"
        class="mb-2"
        :position="t('office.position', { at: index + 1, total: listed.length })"
        :previous-label="t('office.previousOrder')"
        :next-label="t('office.nextOrder')"
        :can-previous="canStep(-1)"
        :can-next="canStep(1)"
        @previous="step(-1)"
        @next="step(1)"
      />
      <div ref="swipeArea">
      <Transition :name="direction === 'previous' ? 'ui-previous' : 'ui-next'">
      <OrderDetail
        v-if="order"
        :key="reference"
        class="ui-card rounded-lg p-5 max-sm:p-3 @max-[22rem]/app:p-4"
        :order="order"
        :delivery-label="office.deliveryLabel(order.deliveryDate)"
        :today="office.today.value"
        :day-move="office.dayMove.value"
        :signature="signature.data.value"
        :records="steps.data.value ?? undefined"
        :editing="editing"
        number-in-title
        @move="office.moveDay(order, $event)"
      />
      </Transition>
      </div>
      <p v-if="!order" class="py-10 text-center text-muted">{{ t('office.notFound') }}</p>
      </AsyncRegion>
    </div>

    <template v-if="order" #bar>
      <!-- The invoice's button says the total itself. -->
      <OrderTotal v-if="!invoice.state.value" :order="order" />
      <OrderActions
        :order="order"
        :late="isLate(order, office.today.value)"
        :confirming="office.confirming.value === order.reference"
        :disabled="!office.online.value"
        :answering="office.answering.value"
        :answer-failed="office.answerFailed.value"
        :undoing="office.undoing.value"
        :invoice="invoice.state.value"
        :view="view"
        @confirm="confirm(order.reference)"
        @answer="office.answerCancel(order, $event)"
        @undo="office.undo({ references: [order.reference], label: office.orderLabel(order) })"
        @retry-invoice="invoice.retry"
      />
    </template>
  </OfficeLayout>
</template>
