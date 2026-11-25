<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useFormat } from '@/shared/format'
import { usePreferencesStore } from '@/shared/preferences'
import { useDesk } from '@/shared/useDesk'
import { useHistoryQuery } from '../../data/queries'
import type { PastOrder } from '../../model'
import { askedQuantities } from '../../model/change'
import { splitHistory } from './history'
import HistoryRow from '../components/HistoryRow.vue'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from '../components/OrderLayout.vue'
import PastOrderDrawer from '../components/PastOrderDrawer.vue'
import PastOrderPanel from '../components/PastOrderPanel.vue'
import ReplaceOrderDialog from '../components/ReplaceOrderDialog.vue'
import { useSendState } from './sendState'
import { useAskedOrder } from './useAskedOrder'
import { useCancelRequest } from './useCancelRequest'
import { useOrder } from './useOrder'
import { useReload } from './useReload'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const format = useFormat()
const order = useOrder()
const retry = useReload()
const cancel = useCancelRequest(order)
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

const showOlder = ref(false)
const pending = ref<PastOrder>()
const confirm = useTemplateRef('confirm')

const orders = computed(() => history.data.value ?? [])
const today = computed(() => order.session.data.value?.today)
const { asked, open, marked, toggle } = useAskedOrder({ orders, today, showOlder })
const split = computed(() => (today.value ? splitHistory(orders.value, today.value, { showOlder: showOlder.value }) : undefined))
const drawerOrder = computed(() => orders.value.find((item) => item.reference === open.value))
const drawer = useTemplateRef<InstanceType<typeof PastOrderDrawer>>('drawer')

watch(
  [drawerOrder, desk],
  async ([past, isDesk]) => {
    await nextTick()
    if (past && !isDesk) drawer.value?.open()
    else drawer.value?.close()
  },
  { flush: 'post' },
)

function closeDrawer() {
  if (open.value) toggle(open.value)
}

// On a desk the open order lives in the address, so a refresh keeps it; it starts on the next delivery.
const selected = computed<PastOrder | undefined>(() => asked.value ?? split.value?.upcoming[0] ?? split.value?.pastMonths[0]?.orders[0])

function select(past: PastOrder) {
  router.replace({ query: { ...route.query, order: past.reference } })
}

function orderAgain(past: PastOrder) {
  if (sendState.locked.value || order.change.value) return
  if (order.isEmpty.value) apply(past)
  else {
    pending.value = past
    confirm.value?.open()
  }
}

function change(past: PastOrder) {
  if (order.startChange(past)) router.push({ name: 'order-review' })
}

function apply(past: PastOrder) {
  const key = order.draftKey.value
  if (!key || order.change.value) return
  // A product the business no longer lists is left out.
  const listed = Object.entries(askedQuantities(past)).filter(([productId]) => order.productsById.value.has(productId))
  order.drafts.replaceQuantities(key, Object.fromEntries(listed))
  router.push({ name: backTo.value })
}
</script>

<template>
  <OrderLayout
    :title="t('order.historyTitle')"
    :back="{ name: backTo }"
    :back-label="backTo === 'order-catalog' ? t('order.catalogTitle') : t('order.usualTitle')"
  >
    <ListStatus
      v-if="history.isPending.value || failed || !split"
      :failed="failed"
      @retry="retry"
    />
    <p v-else-if="orders.length === 0" class="px-4 py-12 text-center text-muted">{{ t('order.historyEmpty') }}</p>
    <template v-else>
      <section aria-labelledby="history-upcoming">
        <h2 id="history-upcoming" class="px-4 pt-5 pb-2 quiet-label desk:px-3">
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
            :data-order="past.reference"
            tabindex="-1"
            :selected="(desk ? selected?.reference : marked) === past.reference"
            :changing="order.change.value?.reference === past.reference"
            :can-change="order.canStartChange(past)"
            :busy="!!order.change.value"
            :withdraw-failed="cancel.withdrawFailed.value === past.reference"
            @toggle="toggle(past.reference)"
            @select="select(past)"
            @order-again="orderAgain(past)"
            @change="change(past)"
            @withdraw="cancel.withdraw(past)"
          />
        </ul>
      </section>

      <section v-if="split.pastMonths.length > 0 || split.olderCount > 0" aria-labelledby="history-past">
        <h2 id="history-past" class="px-4 pt-6 pb-1 quiet-label desk:px-3">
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
              :data-order="past.reference"
              tabindex="-1"
              :selected="(desk ? selected?.reference : marked) === past.reference"
              :changing="order.change.value?.reference === past.reference"
              :can-change="order.canStartChange(past)"
              :busy="!!order.change.value"
              :withdraw-failed="cancel.withdrawFailed.value === past.reference"
              @toggle="toggle(past.reference)"
              @select="select(past)"
              @order-again="orderAgain(past)"
              @change="change(past)"
              @withdraw="cancel.withdraw(past)"
            />
          </ul>
        </template>
        <div v-if="split.olderCount > 0" class="px-4 pt-4 desk:px-3">
          <button
            type="button"
            class="pressable flex h-11 w-full items-center justify-center rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap"
            @click="showOlder = true"
          >
            {{ t('order.historyShowOlder', { n: split.olderCount }) }}
          </button>
        </div>
      </section>
    </template>

    <template v-if="desk && split && orders.length > 0" #aside>
      <PastOrderPanel
        v-if="selected"
        :order="selected"
        :changing="!!order.change.value"
        :can-change="order.canStartChange(selected)"
        :withdraw-failed="cancel.withdrawFailed.value === selected.reference"
        :can-order-again="!sendState.locked.value && !order.change.value"
        @change="change(selected)"
        @withdraw="cancel.withdraw(selected)"
        @order-again="orderAgain(selected)"
      />
      <p v-else class="rounded-lg border border-line px-4 py-6 text-center text-muted">{{ t('order.historyChoose') }}</p>
    </template>

    <ReplaceOrderDialog ref="confirm" :product-count="order.summary.value.productCount" @replace="pending && apply(pending)" />
    <PastOrderDrawer v-if="drawerOrder" ref="drawer" :order="drawerOrder" @close="closeDrawer" />
  </OrderLayout>
</template>
