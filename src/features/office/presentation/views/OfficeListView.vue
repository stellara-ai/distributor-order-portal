<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { summarizeSentOrder } from '@core/ordering'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import BatchSummary from '../components/BatchSummary.vue'
import InboxFilters from '../components/InboxFilters.vue'
import { filterIn, filterOrders, type InboxFilter, isLate, otherFlags, sortOrders } from '../components/inbox'
import OfficeLayout from './OfficeLayout.vue'
import OrderFlags from '../components/OrderFlags.vue'
import { useOffice } from './useOffice'

/**
 * All orders on a phone: the desk table folded into rows, with the same filters
 * and the same order of work. Tapping a row opens the order. A desk shows the table.
 */
const { t, locale } = useI18n()
const router = useRouter()
const route = useRoute()
const format = useFormat()
const { shortText } = useDeliveryTime()
const office = useOffice()
const desk = useDesk()

watch(desk, (wide) => wide && router.replace({ name: 'office-inbox' }), { immediate: true })

// The view lives in the address: All unless a link names one (the queue's "4 ready to confirm" opens Ready),
// and going back from an order, or reloading, returns to the view it was opened from.
const filter = computed<InboxFilter>({
  get: () => filterIn(route.query) ?? 'all',
  set: (view) => void router.replace({ query: { ...route.query, view } }),
})
/** The order last opened from here, kept in the address so going back shows it chosen. */
const lastOpened = computed(() => (typeof route.query.order === 'string' ? route.query.order : undefined))

const orderLink = (reference: string) => ({ name: 'office-order', params: { reference }, query: { view: filter.value } })

/** Notes the order on this page's address first, then opens it, so the way back leads to it. */
async function openOrder(reference: string) {
  await router.replace({ query: { ...route.query, order: reference } })
  await router.push(orderLink(reference))
}

// Back on the list, the order last opened is brought into view.
watch(
  () => (office.loading.value ? undefined : lastOpened.value),
  async (reference) => {
    if (!reference) return
    await nextTick()
    document.querySelector(`[data-reference="${CSS.escape(reference)}"]`)?.scrollIntoView({ block: 'center' })
  },
  { immediate: true },
)

const view = computed(() =>
  sortOrders(
    filterOrders(office.all.value, filter.value, office.today.value),
    { key: 'work', direction: 'asc' },
    locale.value as AppLocale,
    office.today.value,
  ),
)
</script>

<template>
  <OfficeLayout :title="t('office.allOrders')" :back="{ name: 'office-inbox' }">
    <div class="px-4 pt-4 pb-2">
      <InboxFilters v-model="filter" :orders="office.all.value" :today="office.today.value" />
    </div>
    <p v-if="office.loading.value" class="py-10 text-center text-muted" role="status">{{ t('office.loading') }}</p>
    <div v-else-if="office.failed.value" class="py-10 text-center" role="alert">
      <p class="font-semibold">{{ t('order.loadFailed') }}</p>
      <button
        type="button"
        class="raised pressable mt-3 h-11 rounded-lg border border-key-edge bg-key px-5 font-normal hc:font-semibold active:bg-tap"
        @click="office.retry"
      >
        {{ t('order.retry') }}
      </button>
    </div>
    <p v-else-if="view.length === 0" class="px-4 py-10 text-center text-muted">{{ t('office.emptyFilter') }}</p>
    <ul v-else class="space-y-3 px-4 pb-6 max-sm:space-y-1.5 max-sm:px-2">
      <li v-for="order in view" :key="order.reference" class="ui-card overflow-hidden rounded-lg">
        <a
          :href="router.resolve(orderLink(order.reference)).href"
          :data-reference="order.reference"
          :class="order.reference === lastOpened ? 'ui-chosen-card' : 'hover:bg-well'"
          class="ui-row pressable grid min-h-20 max-sm:min-h-16 max-sm:px-2.5 max-sm:py-2 grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-3 px-4 py-4 active:bg-tap"
          @click.exact.prevent="openOrder(order.reference)"
        >
          <span class="min-w-0">
            <span class="block leading-snug [overflow-wrap:anywhere]" :class="order.status === 'sent' ? 'font-strong' : 'font-semibold'">
              {{ order.location.name }}
            </span>
            <span class="block text-sm text-muted [overflow-wrap:anywhere]"><span class="tabular font-strong text-ink">{{ order.reference }}</span>{{ t('order.summary.separator') }}{{ order.location.clientName }}</span>
            <!-- One date per row: when a delivered order arrived (its flag says Delivered), otherwise the day it is due. -->
            <span
              class="tabular mt-0.5 block text-sm"
              :class="isLate(order, office.today.value) ? 'text-problem' : ''"
            >
              <template v-if="order.status === 'delivered' && order.deliveredAt">
                {{ format.dateTime(order.deliveredAt) }}
              </template>
              <template v-else>
                {{ office.deliveryLabel(order.deliveryDate) }}<template v-if="order.deliveryTime">{{ t('order.summary.separator') }}{{ shortText(order.deliveryTime) }}</template>
              </template>
            </span>
        </span>
          <!-- A canceled order's total is not money coming in. -->
          <span class="tabular self-start" :class="order.status === 'canceled' ? 'text-muted line-through' : 'font-figure'">{{ format.money(summarizeSentOrder(order).total) }}</span>
          <AppIcon name="chevron-right" :size="20" class="col-start-3 row-span-2 row-start-1 text-muted" />
          <OrderFlags class="col-span-2 mt-1.5" :flags="otherFlags(order, office.today.value)" />
        </a>
      </li>
    </ul>

    <!-- Under Ready, "Confirm all" comes after the last order: reaching it means passing every order it will confirm. -->
    <div v-if="filter === 'ready' && view.length > 1 && !office.loading.value && !office.failed.value" class="px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
      <BatchSummary id="confirm-all" class="mb-2 justify-center" :orders="view" />
      <button
        type="button"
        aria-describedby="confirm-all"
        class="raised pressable flex min-h-13 w-full items-center justify-center rounded-lg bg-brand px-5 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
        :disabled="office.confirmingMany.value || !office.online.value"
        @click="office.confirmMany(view.map((order) => order.reference))"
      >
        {{ office.confirmingMany.value ? t('office.confirming') : t('office.confirmAll', view.length) }}
      </button>
    </div>
  </OfficeLayout>
</template>
