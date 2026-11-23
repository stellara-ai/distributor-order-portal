<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { Thousandths } from '@core/money'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import { usePreferencesStore } from '@/shared/preferences'
import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import { useHistoryQuery } from '../../data/queries'
import type { PastOrder } from '../../model'
import { splitHistory } from './history'
import HistoryRow from '../components/HistoryRow.vue'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from '../components/OrderLayout.vue'
import PastOrderLines from '../components/PastOrderLines.vue'
import { useSendState } from './sendState'
import { useOrder } from './useOrder'
import { useReload } from './useReload'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const format = useFormat()
const { fullText } = useDeliveryTime()
const order = useOrder()
const retry = useReload()
const sendState = useSendState(order)
const history = useHistoryQuery(order.locationId)
// The orders wait on the session: if it never arrived, they never will.
const failed = computed(() => order.session.isLoadingError.value || history.isError.value)
const desk = useDesk()
const preferences = usePreferencesStore()

// Back returns to the list the chef came from; opened directly, to the list the app opens on.
const backTo = computed<'order-usual' | 'order-catalog'>(() => {
  const previous: unknown = window.history.state?.back
  const name = typeof previous === 'string' ? router.resolve(previous).name : undefined
  if (name === 'order-usual' || name === 'order-catalog') return name
  return preferences.startView === 'all' ? 'order-catalog' : 'order-usual'
})

const open = ref<string>()
const showOlder = ref(false)
const pending = ref<PastOrder>()
const confirm = ref<HTMLDialogElement>()

const orders = computed(() => history.data.value ?? [])
const today = computed(() => order.session.data.value?.today)
const split = computed(() => (today.value ? splitHistory(orders.value, today.value, { showOlder: showOlder.value }) : undefined))

// On a desk the open order lives in the address, so a refresh keeps it; it starts on the next delivery.
const selected = computed<PastOrder | undefined>(() => {
  const reference = route.query.order
  const chosen = typeof reference === 'string' ? orders.value.find((item) => item.reference === reference) : undefined
  return chosen ?? split.value?.upcoming[0] ?? split.value?.pastMonths[0]?.orders[0]
})

function select(past: PastOrder) {
  router.replace({ query: { ...route.query, order: past.reference } })
}

function orderAgain(past: PastOrder) {
  if (sendState.locked.value) return
  if (order.isEmpty.value) apply(past)
  else {
    pending.value = past
    confirm.value?.showModal()
  }
}

function apply(past: PastOrder) {
  const locationId = order.locationId.value
  if (!locationId) return
  // A product the business no longer lists is left out.
  const quantities: Record<string, Thousandths> = {}
  for (const line of past.lines) {
    if (order.productsById.value.has(line.productId)) quantities[line.productId] = line.quantity
  }
  order.drafts.replaceQuantities(locationId, quantities)
  confirm.value?.close()
  router.push({ name: backTo.value })
}
</script>

<template>
  <OrderLayout
    :title="t('order.historyTitle')"
    :back="{ name: backTo }"
    :back-label="backTo === 'order-catalog' ? t('order.catalogTitle') : t('order.usualTitle')"
    :action-label="t('order.review')"
    :action-disabled="order.isEmpty.value"
    @action="router.push({ name: 'order-review' })"
  >
    <ListStatus
      v-if="history.isPending.value || failed || !split"
      :failed="failed"
      @retry="retry"
    />
    <p v-else-if="orders.length === 0" class="px-4 py-12 text-center text-muted">{{ t('order.historyEmpty') }}</p>
    <template v-else>
      <section aria-labelledby="history-upcoming">
        <h2 id="history-upcoming" class="px-4 pt-5 pb-2 text-sm font-bold tracking-wide text-muted uppercase desk:px-3">
          {{ t('order.historyUpcoming') }}
        </h2>
        <p v-if="split.upcoming.length === 0" class="border-b border-line px-4 pb-4 text-muted desk:px-3">
          {{ t('order.historyNoneUpcoming') }}
        </p>
        <ul v-else class="border-t border-line">
          <HistoryRow
            v-for="past in split.upcoming"
            :key="past.reference"
            :order="past"
            :desk="desk"
            :expanded="open === past.reference"
            :selected="desk && selected?.reference === past.reference"
            @toggle="open = open === past.reference ? undefined : past.reference"
            @select="select(past)"
            @order-again="orderAgain(past)"
          />
        </ul>
      </section>

      <section v-if="split.pastMonths.length > 0 || split.olderCount > 0" aria-labelledby="history-past">
        <h2 id="history-past" class="px-4 pt-6 pb-1 text-sm font-bold tracking-wide text-muted uppercase desk:px-3">
          {{ t('order.historyPast') }}
        </h2>
        <template v-for="group in split.pastMonths" :key="group.month">
          <h3 class="px-4 pt-3 pb-2 font-bold desk:px-3">{{ format.month(group.month) }}</h3>
          <ul class="border-t border-line">
            <HistoryRow
              v-for="past in group.orders"
              :key="past.reference"
              :order="past"
              :desk="desk"
              :expanded="open === past.reference"
              :selected="desk && selected?.reference === past.reference"
              @toggle="open = open === past.reference ? undefined : past.reference"
              @select="select(past)"
              @order-again="orderAgain(past)"
            />
          </ul>
        </template>
        <div v-if="split.olderCount > 0" class="px-4 pt-4 desk:px-3">
          <button
            type="button"
            class="pressable flex h-11 w-full items-center justify-center rounded-lg border border-line-strong px-4 font-semibold active:bg-well"
            @click="showOlder = true"
          >
            {{ t('order.historyShowOlder', { n: split.olderCount }) }}
          </button>
        </div>
      </section>
    </template>

    <template v-if="desk && split && orders.length > 0" #aside>
      <section
        v-if="selected"
        class="flex min-h-72 flex-col rounded-xl border border-line-strong bg-ground"
        :aria-label="t('order.forDay', { day: format.day(selected.deliveryDate) })"
      >
        <div class="shrink-0 border-b border-line px-4 py-3">
          <h2 class="text-lg font-bold">{{ t('order.forDay', { day: format.day(selected.deliveryDate) }) }}</h2>
          <p v-if="selected.deliveryTime" class="font-semibold">{{ fullText(selected.deliveryTime) }}</p>
          <p class="text-sm text-muted">
            {{ t('order.sentAt', { reference: selected.reference, time: format.dateTime(selected.sentAt) }) }}
          </p>
        </div>
        <PastOrderLines :order="selected" class="px-4 py-2" />
        <div class="shrink-0 border-t border-line p-3">
          <button
            type="button"
            class="pressable flex h-11 w-full items-center justify-center gap-2 rounded-lg border-2 border-brand bg-ground px-4 font-semibold text-brand-text active:bg-brand-tint"
            :disabled="sendState.locked.value"
            @click="orderAgain(selected)"
          >
            <AppIcon name="repeat" :size="20" />
            <span>{{ t('order.orderAgain') }}</span>
          </button>
        </div>
      </section>
      <p v-else class="rounded-xl border border-line px-4 py-6 text-center text-muted">{{ t('order.historyChoose') }}</p>
    </template>

    <dialog
      ref="confirm"
      class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-ground p-5 text-ink backdrop:bg-black/55"
      :aria-label="t('order.replaceTitle')"
    >
      <h2 class="text-lg font-bold">{{ t('order.replaceTitle') }}</h2>
      <p class="mt-2 text-muted">{{ t('order.replaceBody', order.summary.value.productCount) }}</p>
      <div class="mt-5 flex flex-col gap-2">
        <button
          type="button"
          class="pressable h-12 rounded-xl bg-brand font-bold text-on-brand active:bg-brand-press"
          @click="pending && apply(pending)"
        >
          {{ t('order.replaceConfirm') }}
        </button>
        <button type="button" class="pressable h-12 rounded-xl border border-line-strong font-semibold active:bg-well" @click="confirm?.close()">
          {{ t('order.keepCurrent') }}
        </button>
      </div>
    </dialog>
  </OrderLayout>
</template>
