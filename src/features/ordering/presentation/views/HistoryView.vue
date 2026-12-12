<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import { invoiceLinkState } from '@/shared/invoiceLink'
import { useDesk } from '@/shared/useDesk'
import { useHistoryQuery, useInvoiceLinkQuery, useLocationMoneyQuery, useOrderHistoryQuery, useSignatureQuery } from '../../data/queries'
import type { PastOrder } from '../../model'
import { splitHistory } from './history'
import HistoryRow from '../components/HistoryRow.vue'
import HistorySearchBar from '../components/HistorySearchBar.vue'
import HistoryTabs from '../components/HistoryTabs.vue'
import { useRegion } from '@/shared/region'
import RegionNotice from '@/shared/RegionNotice.vue'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from './OrderLayout.vue'
import PastOrderContent from '../components/PastOrderContent.vue'
import LocationBalance from '../components/LocationBalance.vue'
import PastOrderDrawer from '../components/PastOrderDrawer.vue'
import ReplaceOrderDialog from '../components/ReplaceOrderDialog.vue'
import { asShown } from '../../model/officeShown'
import { useSendState } from './sendState'
import { useAskedOrder, useStillShown } from './useAskedOrder'
import { useCancelRequest } from './useCancelRequest'
import { useHistoryKeys } from './useHistoryKeys'
import { useHistorySearch } from './useHistorySearch'
import { useProductPhotos } from './useProductPhotos'
import OrderFilterSheet from '@/shared/OrderFilterSheet.vue'
import ExportSheet from '@/shared/ExportSheet.vue'
import { useListBefore } from './useListBefore'
import { useOrder } from './useOrder'
import { useReload } from './useReload'
import { useCustomerExporting } from './useCustomerExporting'
import { useOrderAgain } from './useOrderAgain'
import { useFavorites } from './useFavorites'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const order = useOrder()
const retry = useReload()
const cancel = useCancelRequest(order)
const sendState = useSendState(order)
const history = useHistoryQuery(order.locationId)
// The orders wait on the session: if it never arrived, they never will.
const { region } = useRegion(order.session, history)
const failed = computed(() => region.value.state === 'error')
const desk = useDesk()
const backTo = useListBefore() // Back returns to the list the chef came from.

const showOlder = ref(false)
const confirm = useTemplateRef('confirm')

const orders = computed(() => history.data.value ?? [])
const today = computed(() => order.session.data.value?.today)
const { asked, open, marked, toggle, missing } = useAskedOrder({ orders, today, showOlder, loaded: computed(() => history.isSuccess.value), locationId: order.locationId, setLocation: order.setLocation })
const split = computed(() => (today.value ? splitHistory(orders.value, today.value, { showOlder: showOlder.value }) : undefined))
const { drawerOrder, shownOrder } = useStillShown(orders, open)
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

const isUpcoming = (past: PastOrder) => split.value?.upcoming.includes(past) ?? false

// The tab lives in the address. Unsaid, it is the one that has the order asked for, or else the one with something to read.
const view = computed<'upcoming' | 'past'>({
  get: () => {
    if (route.query.view === 'past' || route.query.view === 'upcoming') return route.query.view
    if (asked.value) return isUpcoming(asked.value) ? 'upcoming' : 'past'
    return split.value && split.value.upcoming.length === 0 ? 'past' : 'upcoming'
  },
  set: (next) => void router.replace({ query: { ...route.query, view: next, order: undefined } }),
})

const finding = useHistorySearch(orders, today)
const filterSheet = useTemplateRef('filterSheet')

const groups = finding.shown(split, view)

// On a desk the open order lives in the address too, so a refresh keeps it; it starts on the tab's first.
const selected = computed<PastOrder | undefined>(() => asked.value ?? groups.value[0]?.orders[0])
const headingId = useId()

const photos = useProductPhotos(order)

function openOrder(past: PastOrder) {
  if (desk.value) void router.replace({ query: { ...route.query, view: view.value, order: past.reference } })
  else toggle(past.reference)
}

const listed = computed(() => groups.value.flatMap((group) => group.orders))

// Export what is shown: the tab's orders, or what the filters find.
const exportSheet = useTemplateRef('exportSheet')
const exporting = useCustomerExporting(() => ({ orders: listed.value, location: order.session.data.value?.locations.find((place) => place.id === order.locationId.value), today: today.value, search: finding.asking.value ? finding.search.value : undefined, tab: view.value }))
useHistoryKeys({ listed, selected, desk, select: openOrder })

/** On a phone in its drawer, on a desk beside the list. */
const opened = computed(() => (desk.value ? selected.value : drawerOrder.value))
const signature = useSignatureQuery(computed(() => opened.value?.signed?.filter((record) => record.signaturePath).at(-1)?.signaturePath))
const steps = useOrderHistoryQuery(opened)
/** Shown only when the business lets the location's people see their balance. */
const money = useLocationMoneyQuery(order.locationId)
const invoiceLink = useInvoiceLinkQuery(computed(() => (typeof opened.value?.invoice === 'object' ? opened.value.invoice.path : undefined)))

/** What the chef may do with an order, wherever it is open. */
/** The order as this location's people are shown it: the office's marks follow the business's switches. */
const seen = (past: PastOrder) => asShown(past, order.session.data.value?.officeShown?.[past.locationId])
function offers(past: PastOrder) {
  return {
    order: seen(past),
    photos: photos.value,
    changing: order.change.value?.reference === past.reference,
    canChange: order.canStartChange(past),
    mayOrder: order.may.value.place, canOrderAgain: order.may.value.place && !sendState.locked.value && !order.change.value,
    withdrawFailed: cancel.withdrawFailed.value === past.reference,
    withdrawing: cancel.withdrawing.value === past.reference,
    signature: past.signed ? signature.data.value : undefined,
    records: past.reference === opened.value?.reference ? (steps.data.value ?? undefined) : undefined,
    invoice: invoiceLinkState(past.invoice, invoiceLink.data.value, invoiceLink.isError.value),
    star: favorites.starOf(past),
    standing: money.data.value?.invoices.find((invoice) => invoice.reference === past.reference),
  }
}

function change(past: PastOrder) {
  if (order.startChange(past)) router.push({ name: 'order-review' })
}

const favorites = useFavorites(order)
const { pending, orderAgain, apply } = useOrderAgain(order, sendState.locked, backTo, () => confirm.value?.open())
</script>

<template>
  <OrderLayout
    :title="t('order.historyTitle')"
    :back="{ name: backTo }"
    :back-label="backTo === 'order-favorites' ? t('favorites.heading') : t('order.productsTab')"
  >
    <RegionNotice class="mx-3 mt-2 max-sm:mx-1.5 sm:mx-0" :region="region" @retry="retry" />
    <LocationBalance v-if="money.data.value" class="mx-4 mt-3 desk:mx-0" :money="money.data.value" />
    <p v-if="missing" role="status" class="mx-4 mt-3 rounded-lg bg-well px-4 py-3 desk:mx-0">{{ t('order.unavailable', { reference: missing }) }}</p>
    <ListStatus v-if="region.state === 'loading' || failed || !split" :failed="failed" @retry="retry" />
    <p v-else-if="orders.length === 0" class="px-4 py-12 text-center text-muted">{{ t('order.historyEmpty') }}</p>
    <div v-else>
      <HistorySearchBar class="mx-4 mt-2 desk:mx-0 desk:mt-0" v-bind="finding.bar.value" @filters="filterSheet?.open(finding.search.value)" @export="exporting.clear(), exportSheet?.open()" @change="finding.setSearch" @clear-words="finding.clearWords" @clear="finding.clear">
        <HistoryTabs v-if="!finding.asking.value" v-model="view" class="min-w-0 flex-1 md:max-w-[50%]" />
      </HistorySearchBar>
      <p v-if="!finding.asking.value && groups.length === 0" class="px-4 py-12 text-center text-muted">{{ view === 'upcoming' ? t('order.historyNoneUpcoming') : t('order.historyNonePast') }}</p>
      <section
        v-for="(group, index) in groups"
        :key="group.key"
        class="ui-card mx-3 mt-4 overflow-hidden rounded-lg max-sm:mx-1.5 max-sm:mt-2 sm:mx-0"
        :aria-labelledby="`${headingId}-${index}`"
      >
        <h2 :id="`${headingId}-${index}`" class="flex items-center gap-2.5 border-b border-line bg-well px-4 py-3 text-base font-strong max-sm:px-3 max-sm:py-2">
          <AppIcon name="calendar" :size="20" />
          <span>{{ group.heading }}</span>
        </h2>
        <ul>
          <HistoryRow
            v-for="past in group.orders"
            :key="past.reference"
            :order="seen(past)"
            :show-day="view === 'past' || finding.asking.value"
            :desk="desk"
            :selected="(desk ? selected?.reference : marked) === past.reference"
            :expanded="open === past.reference"
            :data-order="past.reference"
            tabindex="-1"
            @open="openOrder(past)"
          />
        </ul>
      </section>
      <div v-if="!finding.asking.value && view === 'past' && split.olderCount > 0" class="px-4 pt-4 desk:px-0">
        <button
          type="button"
          class="raised pressable flex h-11 w-full items-center justify-center rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap"
          @click="showOlder = true"
        >
          {{ t('order.historyShowOlder', { n: split.olderCount }) }}
        </button>
      </div>
    </div>

    <template v-if="desk && split && orders.length > 0" #aside>
      <section v-if="selected" data-open-order class="ui-card flex min-h-72 flex-col overflow-hidden rounded-lg" :aria-labelledby="`${headingId}-open`">
        <PastOrderContent
          :key="selected.reference" v-bind="offers(selected)"
          :heading-id="`${headingId}-open`"
          @change="change(selected)"
          @withdraw="cancel.withdraw(selected)"
          @order-again="orderAgain(selected)"
          @star="favorites.toggleStar(selected)"
          @read-invoice="invoiceLink.refetch()"
        />
      </section>
      <p v-else class="ui-card rounded-lg px-4 py-6 text-center text-muted">{{ t('order.historyChoose') }}</p>
    </template>

    <ExportSheet ref="exportSheet" :busy="exporting.busy.value" :nothing="exporting.nothing.value" :failed="exporting.failed.value" invoices @export="exporting.run" />
    <OrderFilterSheet ref="filterSheet" simple with-words :today="today ?? ''" :clients="[]" :locations="[]" :routes="[]" @apply="finding.setSearch" />
    <ReplaceOrderDialog ref="confirm" :product-count="order.summary.value.productCount" @replace="pending && apply(pending)" />
    <PastOrderDrawer
      v-if="shownOrder" ref="drawer"
      v-bind="offers(shownOrder)"
      @close="closeDrawer"
      @change="change(shownOrder)"
      @withdraw="cancel.withdraw(shownOrder)"
      @order-again="orderAgain(shownOrder)"
      @star="favorites.toggleStar(shownOrder)"
      @read-invoice="invoiceLink.refetch()"
    />
  </OrderLayout>
</template>
