<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { orderHasChanges } from '@core/orderChanges'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import InboxFilters from '../components/InboxFilters.vue'
import { filterOrders, hasChefNote, type InboxFilter, isLate, needsALook, nextToConfirm, type Sort, type SortKey, sortOrders } from '../components/inbox'
import OfficeLayout from '../components/OfficeLayout.vue'
import OfficeStatusChip from '../components/OfficeStatusChip.vue'
import OrderDetail from '../components/OrderDetail.vue'
import OrderTable from '../components/OrderTable.vue'
import { firstLineToLook, useReview } from '../components/review'
import { undoKeyLabel } from '../components/undoKey'
import { useOffice } from './useOffice'

/**
 * The desk: the order table beside the open order. Opens sorted by the order of
 * work (soonest delivery, new first). Confirming moves to the next unconfirmed row.
 * Up and down arrows move the selection; Enter on the open order confirms it.
 */
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const office = useOffice()

// The desk opens on Ready, to clear the easy orders in one go; but when an order is
// late it opens on Needs a look, where late orders come first. A view the office
// picks itself stays picked.
const filter = ref<InboxFilter>('ready')
let picked = false
function pick(choice: InboxFilter) {
  picked = true
  filter.value = choice
}
watch(
  () => office.loading.value,
  (loading) => {
    if (loading || picked) return
    if (office.all.value.some((order) => isLate(order, office.today.value))) filter.value = 'needsLook'
  },
  { immediate: true },
)
const sort = ref<Sort>({ key: 'work', direction: 'asc' })

const view = computed(() =>
  sortOrders(filterOrders(office.all.value, filter.value, office.today.value), sort.value, locale.value as AppLocale, office.today.value),
)

// The open order is always one the table lists: switching views opens that view's
// first order, so nothing (Enter above all) can act on an order out of sight.
const selectedReference = computed(() => {
  const wanted = typeof route.query.order === 'string' ? route.query.order : undefined
  if (wanted && view.value.some((order) => order.reference === wanted)) return wanted
  return view.value[0]?.reference
})
const selected = computed(() => office.all.value.find((order) => order.reference === selectedReference.value))

function select(reference: string) {
  return router.replace({ query: { ...route.query, order: reference } })
}

// Review before Confirm (shared with the phone): Review, Enter and the main button take the office to the line first.
const { needsReview, goToLook } = useReview()

/** Review: open the order at the line that needs a look, ready to price it. */
async function review(reference: string) {
  await select(reference)
  await nextTick()
  if (selected.value?.reference === reference) goToLook(selected.value)
}

function toggleSort(key: SortKey) {
  sort.value =
    sort.value.key === key
      ? { key, direction: sort.value.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: key === 'total' || key === 'products' ? 'desc' : 'asc' }
}

/** What "Confirm all" takes: the Ready view, exactly as listed. */
const ready = computed(() => (filter.value === 'ready' ? view.value : []))
/** Said beside "Confirm all": how many of the orders it takes have a note from the chef. */
const withNote = computed(() => ready.value.filter(hasChefNote).length)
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

async function confirm(reference: string) {
  // Worked out before the list refreshes, so "next" is next in the list as it was shown.
  const next = nextToConfirm(view.value, reference)
  const focusAtStart = document.activeElement
  const ok = await office.confirmOne(reference)
  if (!ok) return
  // Move on to the next order, and the keyboard with it, only if the office has not
  // moved on meanwhile: focus still where it was, or fallen to the page with the
  // confirmed row. If it went into the lines or to another row, everything stays put.
  const focusNow = document.activeElement
  const untouched = focusNow === focusAtStart || focusNow === document.body || !focusNow?.isConnected
  if (!untouched) return
  if (reference === selectedReference.value && next) await select(next.reference)
  if (selectedReference.value) focusRow(selectedReference.value)
}

const tableArea = ref<HTMLElement>()

async function focusRow(reference: string) {
  await nextTick()
  tableArea.value?.querySelector<HTMLElement>(`[data-reference="${reference}"]`)?.focus()
}

function detailLines(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-line]')]
}

// Opening an order that needs a look brings that line into view; focus stays in the
// list, so the arrows keep moving between orders.
watch(
  () => selected.value?.reference,
  () => {
    if (selected.value && needsALook(selected.value)) firstLineToLook()?.scrollIntoView({ block: 'nearest' })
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
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const target = event.target as HTMLElement
  if (target.closest('input, textarea, select, [contenteditable="true"], dialog')) return
  const line = target.closest<HTMLElement>('[data-line]')
  if (line) return onLineKey(event, line)
  const onRow = target.classList.contains('olist-row-open')
  if (event.key === 'ArrowRight') {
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
    // An order that needs a look is never confirmed blind: Enter goes to the line first,
    // and confirms once the office has seen it.
    if (needsReview(selected.value)) goToLook(selected.value)
    else confirm(selected.value.reference)
    event.preventDefault()
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <OfficeLayout :title="t('office.title')">
    <!-- The open order takes about a third of the width, 22 to 30rem, so the table fits from where the desk layout starts. -->
    <div class="mx-auto grid h-full max-w-[90rem] grid-cols-[minmax(0,1fr)_clamp(22rem,36vw,30rem)]">
      <section class="flex min-h-0 flex-col px-6 pt-4" :aria-label="t('office.title')">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-3">
          <InboxFilters :model-value="filter" :orders="office.all.value" :today="office.today.value" @update:model-value="pick" />
          <p class="text-xs text-muted">{{ t('office.keyboardHint', { undo: undoKeyLabel() }) }}</p>
        </div>

        <div ref="tableArea" class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
          <p v-if="office.loading.value" class="py-10 text-center text-muted" role="status">{{ t('office.loading') }}</p>
          <div v-else-if="office.failed.value" class="py-10 text-center" role="alert">
            <p class="font-semibold">{{ t('order.loadFailed') }}</p>
            <button
              type="button"
              class="pressable mt-3 h-11 rounded-lg border border-line-strong px-5 font-semibold active:bg-well"
              @click="office.retry"
            >
              {{ t('order.retry') }}
            </button>
          </div>
          <!-- An empty Ready view points to what is left, rather than looking finished. -->
          <div v-else-if="view.length === 0 && filter === 'ready' && needingLook > 0" class="py-10 text-center">
            <p class="text-muted">{{ t('office.readyEmpty', needingLook) }}</p>
            <button
              type="button"
              class="pressable mt-3 min-h-11 rounded-lg border border-waiting bg-ground px-4 text-sm font-bold text-waiting hover:bg-waiting-tint active:bg-waiting-tint"
              @click="pick('needsLook')"
            >
              {{ t('office.showThem', needingLook) }}
            </button>
          </div>
          <p v-else-if="view.length === 0" class="py-10 text-center text-muted">
            {{ filter === 'ready' ? t('office.allCaughtUp') : t('office.emptyFilter') }}
          </p>
          <OrderTable
            v-else
            :orders="view"
            :selected="selectedReference"
            :sort="sort"
            :confirming="office.confirming.value"
            :delivery-label="(date) => office.deliveryLabel(date)"
            :today="office.today.value"
            :show-status="filter === 'confirmed' || filter === 'all'"
            :online="office.online.value"
            :batching="office.confirmingMany.value"
            :show-delivered="filter === 'all'"
            @select="select"
            @sort="toggleSort"
            @confirm="confirm"
            @review="review"
          />
          <!--
            Under Ready, "Confirm all" comes after the last order, lined up with the row
            Confirms: reaching it means passing every order it will confirm.
          -->
          <div v-if="ready.length > 1 && !office.loading.value && !office.failed.value" class="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 px-2 pt-3">
            <p v-if="withNote > 0" id="confirm-all-notes" class="flex items-center gap-1.5 text-sm font-semibold">
              <AppIcon name="note" :size="16" class="shrink-0" />{{ t('office.withNote', withNote) }}
            </p>
            <button
              type="button"
              :aria-describedby="withNote > 0 ? 'confirm-all-notes' : undefined"
              class="pressable min-h-11 rounded-lg border border-brand bg-ground px-4 text-sm font-bold text-brand-text hover:bg-brand-tint active:bg-brand-tint disabled:opacity-60"
              :disabled="office.confirmingMany.value || !office.online.value"
              @click="confirmReady"
            >
              {{ office.confirmingMany.value ? t('office.confirming') : t('office.confirmAll', ready.length) }}
            </button>
          </div>
        </div>
      </section>

      <aside class="flex min-h-0 flex-col border-l border-line" :aria-label="t('office.openOrder')">
        <div v-if="selected" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5">
          <OrderDetail
            :order="selected"
            :delivery-label="office.deliveryLabel(selected.deliveryDate, 'long')"
            :late="isLate(selected, office.today.value)"
          />
        </div>
        <p v-else class="flex flex-1 items-center justify-center px-6 text-center text-muted">{{ t('office.choose') }}</p>

        <div v-if="selected" class="border-t border-line-strong px-6 py-4">
          <!-- Before the office has seen the line without a price, the main button takes it there. -->
          <button
            v-if="selected.status === 'sent' && needsReview(selected)"
            type="button"
            class="pressable flex min-h-13 w-full items-center justify-center rounded-xl bg-waiting px-6 text-lg font-bold text-ground active:opacity-90"
            @click="goToLook(selected)"
          >
            {{ t('office.review') }}
          </button>
          <button
            v-else-if="selected.status === 'sent'"
            type="button"
            class="pressable flex min-h-13 w-full items-center justify-center rounded-xl px-6 text-lg font-bold disabled:bg-well disabled:text-faint"
            :class="needsALook(selected) ? 'bg-waiting text-ground active:opacity-90' : 'bg-brand text-on-brand active:bg-brand-press'"
            :disabled="office.confirming.value === selected.reference || office.confirmingMany.value || !office.online.value"
            :aria-label="office.confirming.value === selected.reference || orderHasChanges(selected) || needsALook(selected) ? undefined : t('office.confirmNext')"
            @click="confirm(selected.reference)"
          >
            <template v-if="office.confirming.value === selected.reference">{{ t('office.confirming') }}</template>
            <!-- The arrow says "and next": confirming moves to the next order, as on the phone. -->
            <template v-else>
              <!-- Reviewed but still unpriced: the button says so, in amber, rather than asking "Are you sure?". -->
              {{ needsALook(selected) ? t('office.confirmWithoutPrice') : orderHasChanges(selected) ? t('office.confirmWithChanges') : t('office.confirmShort') }}
              <AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" />
            </template>
          </button>
          <p v-else class="flex min-h-13 items-center justify-center gap-2">
            <OfficeStatusChip :status="selected.status" :delivered-at="selected.deliveredAt" />
          </p>
        </div>
      </aside>
    </div>
  </OfficeLayout>
</template>
