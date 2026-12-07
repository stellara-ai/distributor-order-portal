<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import AsyncButton from '@/shared/AsyncButton.vue'
import { useRoute, useRouter } from 'vue-router'

import type { CorrectionMethod } from '@core/order'
import type { IsoDate } from '@core/ordering'
import { signatureAhead } from '@core/signing'
import { searchFrom } from '@core/orderSearch'

import type { AppLocale } from '@/shared/i18n'
import BatchSummary from '../components/BatchSummary.vue'
import CancelOrderSheet from '../components/CancelOrderSheet.vue'
import CorrectInvoiceSheet from '../components/CorrectInvoiceSheet.vue'
import ExportSheet from '@/shared/ExportSheet.vue'
import InboxFilters from '../components/InboxFilters.vue'
import { filterIn, filterOrders, type InboxFilter, isLate, isReady, needsPrice, type Sort, type SortKey, sortOrders } from '../components/inbox'
import InvoicePrinting from './InvoicePrinting.vue'
import OfficeLayout from './OfficeLayout.vue'
import OrderActions from '../components/OrderActions.vue'
import OrderTotal from '../components/OrderTotal.vue'
import OrderDetail from '../components/OrderDetail.vue'
import { useLineCredits } from './useLineCredits'
import OrderPayment from './OrderPayment.vue'
import OrderTable from '../components/OrderTable.vue'
import DeskFindBar from '../components/DeskFindBar.vue'
import SaveViewSheet from '../components/SaveViewSheet.vue'
import ViewsSheet from '../components/ViewsSheet.vue'
import FindChips from '@/shared/FindChips.vue'
import OrderFilterSheet from '@/shared/OrderFilterSheet.vue'
import MoreFilters from '../components/MoreFilters.vue'
import { firstToLook, goToLook } from '../components/review'
import type { OfficeOrder, ReasonPick } from '../../model'
import { movedOn } from './pressGuard'
import { useLinePhotos, useOrderHistoryQuery, useSignatureQuery } from '../../data/queries'
import { useInvoice } from './useInvoice'
import { useHeldOrders } from './useHeldOrders'
import { useActionReasons } from './useActionReasons'
import { useInvoiceCorrection } from './useInvoiceCorrection'
import { useLineEditing } from './useLineEditing'
import { useOffice } from './useOffice'
import { useOrderFinder } from './useOrderFinder'
import { useSavedViews } from './useSavedViews'
import { useViewActions } from './useViewActions'
import { useExporting } from './useExporting'
import { provideMoneyLinks } from './moneyLinks'

/**
 * The desk: the order table beside the open order. Opens sorted by the order of
 * work (soonest delivery, new first). An order invoiced stays open, its row in place.
 * Up and down arrows move the selection; Enter on the open order confirms it.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const office = useOffice()
// The history's payments and credit memos open, for whoever keeps payments.
provideMoneyLinks(() => office.may.value.pay)

// The desk opens on Ready, to clear the easy orders in one go; but when an order is
// late it opens on Needs a look, where late orders come first. A view the office
// picks is kept in the address, so it stays picked through a reload or going back.
const opening = ref<InboxFilter>('ready')
const filter = computed(() => filterIn(route.query) ?? opening.value)
const pick = (choice: InboxFilter) => savedViews.show(choice)
watch(
  () => office.loading.value,
  (loading) => {
    if (loading || filterIn(route.query)) return
    if (office.all.value.some((order) => isLate(order, office.today.value))) opening.value = 'needsLook'
  },
  { immediate: true },
)
const sort = ref<Sort>({ key: 'work', direction: 'asc' })

// All finds any order on the server, a page at a time; the other views are the day's work.
const finder = useOrderFinder(() => office.today.value, () => (savedViews.chosen.value ? searchFrom(savedViews.chosen.value.search) : undefined))
const filterSheet = useTemplateRef('filterSheet')

// Saved views: the person's bar on the row, every view in the Views menu; the search on screen can be kept as one.
const savedViews = useSavedViews(() => finder.search.value)
const viewSheet = useTemplateRef('viewSheet')
const viewsMenu = useTemplateRef('viewsMenu')
const openFromMenu = (key: string) => savedViews.openKey(key, pick)
/** Changing one of the person's own views, from the menu: the menu goes, the view's sheet comes. */
const { viewAction, openViewSheet, editFromMenu, mayUpdate, update: updateView, updateError } = useViewActions(savedViews, finder, () => viewSheet.value, () => viewsMenu.value)
const exportSheet = useTemplateRef('exportSheet')
// Export on every view: what its search finds, or the orders it lists.
const exporting = useExporting(() => office.today.value)
function openExport() {
  exporting.clear()
  exportSheet.value?.open()
}
const searching = computed(() => filter.value === 'all')
const workView = computed(() =>
  sortOrders(filterOrders(office.all.value, filter.value, office.today.value), sort.value, locale.value as AppLocale, office.today.value),
)
// An order just invoiced keeps its row until the person leaves the view or changes its sort or search.
const view = useHeldOrders(
  () => (searching.value ? finder.orders.value : workView.value),
  // The office's own copy wins over a search's, which may be older.
  () => [...finder.orders.value, ...office.all.value],
  // While a new search loads, the last one's orders stand in: the list starts afresh again when its own arrive, so they are not held as if worked on.
  () => `${filter.value}|${JSON.stringify(sort.value)}|${JSON.stringify(searching.value ? finder.search.value : {})}|${searching.value && finder.found.isPlaceholderData.value}`,
)
/** The table's sort under All: the search's, said as the table's columns say it. */
const searchSortKeys = { delivery: 'delivery', reference: 'reference', client: 'location' } as const
const tableSort = computed<Sort>(() => {
  if (!searching.value) return sort.value
  const key = finder.search.value.sort === 'sent' ? 'work' : searchSortKeys[finder.search.value.sort]
  return { key, direction: finder.search.value.descending ? 'desc' : 'asc' }
})
const moreBelow = ref<HTMLElement>()
let stopLoading: (() => void) | undefined
watch(moreBelow, (element) => {
  stopLoading?.()
  stopLoading = finder.loadsMoreAt(element)
})
onBeforeUnmount(() => stopLoading?.())

// The open order is always one the table lists: switching views opens that view's
// first order, so nothing (Enter above all) can act on an order out of sight.
const selectedReference = computed(() => {
  const wanted = typeof route.query.order === 'string' ? route.query.order : undefined
  if (wanted && view.value.some((order) => order.reference === wanted)) return wanted
  return view.value[0]?.reference
})
const selected = computed(() => view.value.find((order) => order.reference === selectedReference.value) ?? office.all.value.find((order) => order.reference === selectedReference.value))
const editing = useLineEditing(selected)
const invoice = useInvoice(selected)
const steps = useOrderHistoryQuery(selected)
const signature = useSignatureQuery(computed(() => selected.value?.signed?.filter((record) => record.signaturePath).at(-1)?.signaturePath))
const printing = ref<InstanceType<typeof InvoicePrinting>>()

function select(reference: string) {
  return router.replace({ query: { ...route.query, order: reference } })
}

/** Review: open the order at what needs a look. */
async function review(reference: string) {
  await select(reference)
  await nextTick()
  if (selected.value?.reference === reference) goToLook()
}

function toggleSort(key: SortKey) {
  // Under All the server sorts: by delivery day, number or client; the other columns keep the search's order.
  if (searching.value) {
    const wanted = key === 'delivery' ? 'delivery' : key === 'reference' ? 'reference' : key === 'location' ? 'client' : undefined
    if (!wanted) return
    const now = finder.search.value
    finder.setSearch({ ...now, sort: wanted, descending: now.sort === wanted ? !now.descending : wanted !== 'client' })
    return
  }
  sort.value =
    sort.value.key === key
      ? { key, direction: sort.value.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: key === 'total' || key === 'reference' ? 'desc' : 'asc' }
}

/** What "Confirm all" takes: the Ready view, exactly as listed. */
const ready = computed(() => (filter.value === 'ready' ? view.value : []))
const needingLook = computed(() => filterOrders(office.all.value, 'needsLook', office.today.value).length)

async function confirmReady() {
  const taken = ready.value.map((order) => order.reference)
  const after = view.value.find((order) => !taken.includes(order.reference))
  const openWasTaken = selectedReference.value !== undefined && taken.includes(selectedReference.value)
  await office.confirmMany(taken)
  // The open order may have gone with them: open the first one left, and keep the keyboard there.
  if (openWasTaken && after) await select(after.reference)
  if (selectedReference.value) focusRow(selectedReference.value)
}

/**
 * Invoiced, the order stays open and its row in place, with its time to undo; ↓ goes on to the next
 * (owner, 2026-12-03). The keyboard stays on the row, unless the office has moved on meanwhile.
 */
async function confirm(reference: string) {
  const focusAtStart = document.activeElement
  const ok = await office.confirmOne(reference)
  if (!ok) return
  const focusNow = document.activeElement
  const untouched = focusNow === focusAtStart || focusNow === document.body || !focusNow?.isConnected
  if (untouched && selectedReference.value) focusRow(selectedReference.value)
}

/** The order may leave this view with its new day: the keyboard goes on from the row then open. */
const cancelSheet = useTemplateRef('cancelSheet')
// Correcting its invoice: the sheet asks why (and how, when the business asks each time); the order goes back to be invoiced, and stays on screen.
const correction = useInvoiceCorrection()
const reasons = useActionReasons()
const correctSheet = useTemplateRef('correctSheet')
/** The invoice's number, when it is ready and the person may correct it. */
const correctable = computed(() => (office.may.value.invoice && invoice.state.value?.kind === 'ready' ? invoice.state.value.number : undefined))
async function correctIt(pick: ReasonPick, method: CorrectionMethod, cancel: boolean) {
  if (selected.value && (await correction.correct(selected.value, pick, method, cancel))) correctSheet.value?.close()
}
async function cancelIt(pick: ReasonPick) {
  if (selected.value && (await office.cancelOrder(selected.value, pick))) cancelSheet.value?.close()
}

async function moveDay(order: OfficeOrder, day: IsoDate) {
  if ((await office.moveDay(order, day)) && selectedReference.value) focusRow(selectedReference.value)
}

/** Taken back, the order may leave this view: the keyboard goes on from the row then open. */
async function undo(order: OfficeOrder) {
  if ((await office.undo({ references: [order.reference], label: office.orderLabel(order) })) && selectedReference.value) focusRow(selectedReference.value)
}

const tableArea = ref<HTMLElement>()

async function focusRow(reference: string) {
  await nextTick()
  tableArea.value?.querySelector<HTMLElement>(`[data-reference="${reference}"]`)?.focus()
}

function detailLines(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-line]')]
}

// Opening an order that needs a look brings it into view; focus stays in the
// list, so the arrows keep moving between orders.
watch(
  () => selected.value?.reference,
  () => {
    if (selected.value && (selected.value.status === 'sent' || needsPrice(selected.value))) firstToLook()?.scrollIntoView({ block: 'nearest' })
  },
  { flush: 'post' },
)

// Inside the open order: up and down move between its lines, Enter opens one (the
// line is a button), and left or Escape go back to the order in the list.
function onLineKey(event: KeyboardEvent, line: HTMLElement) {
  const lines = detailLines()
  const index = lines.indexOf(line)
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    lines[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
    event.preventDefault()
  } else if ((event.key === 'ArrowLeft' || event.key === 'Escape') && selectedReference.value) {
    focusRow(selectedReference.value)
    event.preventDefault()
  }
}

// The arrows work from anywhere on the screen, not only from a focused row: they move
// from the open order, and right moves into its lines. They stay out of the way of
// typing, dialogs and shortcuts, and Enter on any other button presses that button.
function onKey(event: KeyboardEvent) {
  // Enter held down acts once: its repeats would press whatever it has just moved to.
  if (event.key === 'Enter' && event.repeat) return event.preventDefault()
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const target = event.target as HTMLElement
  if (target.closest('input, textarea, select, [contenteditable="true"], dialog')) return
  const line = target.closest<HTMLElement>('[data-line]')
  if (line) return onLineKey(event, line)
  const onRow = target.classList.contains('olist-row-open')
  if ((event.key === 'ArrowLeft' || event.key === 'Escape') && target.closest('aside') && selectedReference.value) {
    focusRow(selectedReference.value)
    event.preventDefault()
  } else if (event.key === 'ArrowRight') {
    const first = detailLines()[0]
    if (first) {
      first.focus()
      event.preventDefault()
    }
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const index = view.value.findIndex((order) => order.reference === selectedReference.value)
    const next = index === -1 ? view.value[0] : view.value[index + (event.key === 'ArrowDown' ? 1 : -1)]
    if (next) {
      select(next.reference)
      focusRow(next.reference)
    }
    event.preventDefault()
  } else if (event.key === 'Enter' && (office.confirming.value || office.confirmingMany.value)) {
    // One confirmation at a time, a batch included: an Enter pressed while one runs could land on another order.
    event.preventDefault()
  } else if (event.key === 'Enter' && (onRow || target === document.body) && selected.value?.status === 'sent') {
    // Down, down, Enter must not confirm an order without a price, a late one, nor one asked to be canceled: Enter goes to what to look at, and only the buttons act.
    if (office.may.value.invoice && isReady(selected.value, office.today.value)) confirm(selected.value.reference)
    else {
      goToLook()
      movedOn()
    }
    event.preventDefault()
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
/** Each product's photo beside its line, unless the business turned them off. */
const photos = useLinePhotos()
/** What credit memos took off each of the open order's lines. */
const credits = useLineCredits(selected, computed(() => office.may.value.pay))
</script>

<template>
  <OfficeLayout :title="t('office.title')" title-in-page>
    <!-- The open order takes about a third of the width, 20 to 30rem, so the table fits from where the desk layout starts. On a wide screen it all grows to 112.5rem (1800 points at standard text), and the table takes the extra. -->
    <div class="ui-card overflow-hidden rounded-lg mx-auto grid h-[calc(100%-2rem)] max-w-[112.5rem] grid-cols-[minmax(0,1fr)_clamp(20rem,34vw,30rem)] wide:grid-cols-[minmax(0,1fr)_clamp(22rem,36vw,30rem)] my-4">
      <section class="flex min-h-0 flex-col px-5 pt-5 max-wide:px-2.5 wider:px-6" :aria-label="t('office.title')">
        <!-- One line, so the rows keep the height. Where it has no room, the title stays in the bar and the search goes. -->
        <div class="flex items-center gap-x-6 gap-y-2 pb-3 max-wide:flex-wrap">
          <h1 class="text-[1.75rem] leading-tight font-strong tracking-[-0.025em] max-wide:hidden">{{ t('office.title') }}</h1>
          <InboxFilters class="min-w-0" :model-value="filter" :orders="office.all.value" :today="office.today.value" :bar="savedViews.bar.value" :saved="savedViews.views.value" :saved-chosen="savedViews.chosen.value?.id" @update:model-value="pick" @open-saved="savedViews.open" @leave-saved="finder.leave" @views="viewsMenu?.open()" />
          <div class="ml-auto flex min-w-64 flex-1 items-center justify-end gap-2">
            <DeskFindBar class="max-w-[40rem] min-w-0 flex-1" :suggest="finder.suggest" :filters="finder.filterCount.value" @pick="finder.pick" @filters="filterSheet?.open(finder.search.value)" @export="openExport" />
          </div>
        </div>

        <FindChips v-if="searching" class="pb-3" :words="finder.search.value.words" :chips="finder.chips.value" :matches="finder.matches.value" :sort-line="finder.sortLine.value" :view="viewAction" :base="finder.baseLine.value" :update="mayUpdate" :update-error="updateError" :updating="savedViews.busy.value" @update="updateView" @view="openViewSheet" @change="finder.setSearch" @clear-words="finder.setWords('')" />
        <div ref="tableArea" class="scroll-fade -mr-(--scroll-lane) min-h-0 flex-1 overflow-x-auto overflow-y-scroll overscroll-contain pb-6">
          <AsyncRegion :region="office.region.value" shape="rows" @retry="office.retry">
          <!-- An empty Ready view points to what is left, rather than looking finished. -->
          <div v-if="view.length === 0 && filter === 'ready' && needingLook > 0" class="py-10 text-center">
            <p class="text-muted">{{ t('office.readyEmpty', needingLook) }}</p>
            <button
              type="button"
              class="raised pressable mt-3 min-h-11 rounded-lg border border-waiting-edge bg-chosen px-4 text-sm font-bold text-waiting hover:bg-waiting-tint active:bg-waiting-tint"
              @click="pick('needsLook')"
            >
              {{ t('office.showThem', needingLook) }}
            </button>
          </div>
          <div v-else-if="searching && view.length === 0 && !finder.found.isPending.value" class="py-10 text-center">
            <p class="text-muted [overflow-wrap:anywhere]" role="status">{{ finder.search.value.words ? t('order.noMatches', { query: finder.search.value.words }) : finder.asking.value ? t('find.noMatchFiltered') : t('find.emptySearch') }}</p>
            <button v-if="finder.asking.value" type="button" class="pressable mt-3 min-h-11 rounded-lg px-4 font-semibold text-brand-text active:bg-tap" @click="finder.clearAll">{{ t('find.clearFilters') }}</button>
          </div>
          <p v-else-if="view.length === 0 && !searching" class="py-10 text-center text-muted">
            {{ filter === 'ready' ? t('office.allCaughtUp') : t('office.emptyFilter') }}
          </p>
          <OrderTable
            v-else
            :orders="view"
            :selected="selectedReference"
            :sort="tableSort"
            :confirming="office.confirming.value"
            :delivery-label="(date) => office.deliveryLabel(date)"
            :today="office.today.value"
            :show-status="filter === 'confirmed' || filter === 'unpaid' || filter === 'all'"
            :show-invoice="filter !== 'ready'"
            :online="office.online.value"
            :batching="office.confirmingMany.value"
            :may-invoice="office.may.value.invoice"
            @select="select"
            @sort="toggleSort"
            @confirm="confirm"
            @review="review"
          />
          <div v-if="searching" ref="moreBelow" class="py-3 text-center text-sm text-muted">{{ finder.found.isFetchingNextPage.value ? t('find.loadMore') : '' }}</div>
          <!--
            Under Ready, "Confirm all" comes after the last order, lined up with the row
            Confirms: reaching it means passing every order it will confirm.
          -->
          <div v-if="office.may.value.invoice && ready.length > 1" class="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 px-2 pt-3">
            <BatchSummary id="confirm-all" :orders="ready" />
            <AsyncButton
              aria-describedby="confirm-all"
              class="raised pressable min-h-11 rounded-lg border border-brand-edge bg-chosen px-4 text-sm font-normal hc:font-semibold text-brand-text hover:bg-brand-tint active:bg-brand-tint disabled:opacity-60"
              :busy="office.confirmingMany.value"
              :disabled="!office.online.value"
              :label="t('office.confirmAll', ready.length)"
              :busy-label="t('office.confirming')"
              @click="confirmReady"
            />
          </div>
          </AsyncRegion>
        </div>
      </section>

      <aside class="flex min-h-0 flex-col overflow-hidden border-l border-line" :aria-label="t('office.openOrder')">
        <div v-if="selected" class="scroll-fade min-h-0 flex-1 overflow-y-auto overscroll-contain pt-5 pb-(--shadow-room) pr-[calc(1.5rem-var(--scroll-lane))] pl-6 [scrollbar-gutter:stable] wider:pt-6 wider:pr-[calc(2rem-var(--scroll-lane))] wider:pl-8">
          <OrderDetail
            :photos="photos"
            :order="selected"
            :credits="credits"
            :delivery-label="office.deliveryLabel(selected.deliveryDate)"
            :today="office.today.value"
            :day-move="office.dayMove.value"
            :look="office.look.value"
            @handled="office.handleLook(selected)"
            :signature="signature.data.value"
            :records="steps.data.value ?? undefined"
            :history-loading="steps.isPending.value"
            :editing="editing"
            @move="moveDay(selected, $event)"
            @cancel="cancelSheet?.open()"
            :void-label="correctable ? correction.label(correctable) : undefined"
            @correct="correctSheet?.open()"
          >
            <template v-if="selected.payment" #payment>
              <OrderPayment :order="{ ...selected, payment: selected.payment }" :may-pay="office.may.value.pay" :today="office.today.value" />
            </template>
          </OrderDetail>
        </div>
        <p v-else class="flex flex-1 items-center justify-center px-6 text-center text-muted">{{ t('office.choose') }}</p>

        <div v-if="selected" class="border-t border-line px-6 pt-3 pb-4 wider:px-8 wider:pt-4 wider:pb-5">
          <!-- The invoice's button says the total itself. -->
          <OrderTotal v-if="!invoice.state.value" :order="selected" />
          <OrderActions
            :order="selected"
            :late="isLate(selected, office.today.value)"
            :may="office.may.value"
            :confirming="office.confirming.value === selected.reference"
            :disabled="office.confirmingMany.value || !office.online.value"
            :answering="office.answering.value"
            :answer-failed="office.answerFailed.value" :answer-refused="office.answerRefused.value"
            :undoing="office.undoing.value"
            :invoice="invoice.state.value"
            :view="filter"
            @confirm="confirm(selected.reference)"
            @answer="office.answerCancel(selected, $event)"
            @undo="undo(selected)"
            @print="printing?.press()"
            @retry-invoice="invoice.retry"
          />
          <InvoicePrinting
            v-if="invoice.state.value?.kind === 'ready'"
            :key="selected.reference"
            ref="printing"
            :reference="selected.reference"
            :number="invoice.state.value.number"
            :url="invoice.state.value.url"
          />
        </div>
      </aside>
    </div>
    <ViewsSheet
      ref="viewsMenu"
      :bar="savedViews.bar.value"
      :views="savedViews.views.value"
      :chosen="savedViews.chosen.value?.id ?? (filter === 'all' ? undefined : filter)"
      :error="savedViews.barError.value"
      @open="openFromMenu"
      @set-bar="savedViews.setBar"
      @edit="editFromMenu"
    />
    <SaveViewSheet
      ref="viewSheet"
      :busy="savedViews.busy.value"
      :error="savedViews.error.value"
      @save="(change) => savedViews.save(change, () => viewSheet?.close())"
      @remove="(id) => savedViews.remove(id, () => viewSheet?.close())"
    />
    <ExportSheet ref="exportSheet" :busy="exporting.busy.value" :nothing="exporting.nothing.value" :failed="exporting.failed.value" :invoices="office.may.value.invoice" @export="(kind) => exporting.run(kind, exporting.targetOf(filter, finder.search.value, workView))" />
    <OrderFilterSheet ref="filterSheet" :today="office.today.value ?? ''" :clients="finder.clients.value" :locations="finder.locations.value" :routes="finder.routes.value" @apply="finder.setSearch">
      <template #more="{ search: draft, change }"><MoreFilters :search="draft" :has-words="finder.hasWords" :payment-words="finder.paymentWords" @change="change" /></template>
    </OrderFilterSheet>
    <CancelOrderSheet v-if="selected" ref="cancelSheet" :reference="selected.reference" :busy="office.cancelling.value" :error="office.cancelFailed.value ? t('office.businessCancel.failed') : undefined" :reasons="reasons" @cancel="cancelIt" />
    <CorrectInvoiceSheet
      v-if="selected && correctable"
      ref="correctSheet"
      :number="correctable"
      :signed-by="signatureAhead(selected)?.signerName"
      :paid="selected.payment && { cents: selected.payment.paidCents, client: selected.location.clientName }"
      :method="correction.method.value"
      :reasons="reasons"
      :busy="correction.correctingBusy.value"
      :error="correction.correctFailed.value ? t('office.correction.failed') : undefined"
      @correct="correctIt"
    />
  </OfficeLayout>
</template>
