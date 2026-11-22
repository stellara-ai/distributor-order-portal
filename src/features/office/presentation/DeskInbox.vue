<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { orderHasChanges } from '@core/orderChanges'

import type { AppLocale } from '@/app/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import type { OfficeOrder } from '../model'
import InboxFilters from './InboxFilters.vue'
import { filterOrders, type InboxFilter, isLate, needsALook, nextToConfirm, type Sort, type SortKey, sortOrders } from './inbox'
import OfficeLayout from './OfficeLayout.vue'
import OfficeStatusChip from './OfficeStatusChip.vue'
import OrderDetail from './OrderDetail.vue'
import OrderTable from './OrderTable.vue'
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

const filter = ref<InboxFilter>('toConfirm')
const sort = ref<Sort>({ key: 'work', direction: 'asc' })

const view = computed(() =>
  sortOrders(filterOrders(office.all.value, filter.value), sort.value, locale.value as AppLocale, office.today.value),
)

const selectedReference = computed(() => {
  const wanted = typeof route.query.order === 'string' ? route.query.order : undefined
  if (wanted && office.all.value.some((order) => order.reference === wanted)) return wanted
  return view.value[0]?.reference
})
const selected = computed(() => office.all.value.find((order) => order.reference === selectedReference.value))

function select(reference: string) {
  return router.replace({ query: { ...route.query, order: reference } })
}

/**
 * Orders whose line without a price the office has been taken to. Until then, an
 * order that needs a look offers Review, not Confirm, in its row, in the open order
 * and on Enter; afterwards it can be confirmed as it is. Kept for this visit only.
 */
const reviewed = ref(new Set<string>())

function needsReview(order: OfficeOrder): boolean {
  return needsALook(order) && !reviewed.value.has(order.reference)
}

function markReviewed(reference: string) {
  if (!reviewed.value.has(reference)) reviewed.value = new Set(reviewed.value).add(reference)
}

/** Takes the office to the open order's first line without a price. */
function goToLook() {
  const line = firstLineToLook()
  if (!line || !selected.value) return
  line.focus()
  markReviewed(selected.value.reference)
}

/** Review: open the order at the line that needs a look, ready to price it. */
async function review(reference: string) {
  await select(reference)
  await nextTick()
  goToLook()
}

// Reaching that line any other way (Tab, a click) counts as having seen it too.
function onDetailFocus(event: FocusEvent) {
  const target = event.target as HTMLElement
  if (selected.value && target.closest('[data-needs-look]')) markReviewed(selected.value.reference)
}

function toggleSort(key: SortKey) {
  sort.value =
    sort.value.key === key
      ? { key, direction: sort.value.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: key === 'total' || key === 'products' ? 'desc' : 'asc' }
}

async function confirm(reference: string) {
  // Worked out before the list refreshes, so "next" is next in the list as it was shown.
  const next = nextToConfirm(view.value, reference)
  const ok = await office.confirmOne(reference)
  if (!ok) return
  if (reference === selectedReference.value && next) await select(next.reference)
  // The confirmed row leaves the list; the keyboard carries on from the order now open.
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

/** The open order's first line without a price, product or request: what "needs a look" means. */
function firstLineToLook(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-line][data-needs-look]')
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
  } else if (event.key === 'Enter' && (onRow || target === document.body) && selected.value?.status === 'sent') {
    // An order that needs a look is never confirmed blind: Enter goes to the line first,
    // and confirms once the office has seen it.
    if (needsReview(selected.value)) goToLook()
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
          <InboxFilters v-model="filter" :orders="office.all.value" />
          <p class="text-xs text-muted">{{ t('office.keyboardHint') }}</p>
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
          <p v-else-if="view.length === 0" class="py-10 text-center text-muted">
            {{ filter === 'toConfirm' ? t('office.allCaughtUp') : t('office.emptyFilter') }}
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
            :reviewed="reviewed"
            @select="select"
            @sort="toggleSort"
            @confirm="confirm"
            @review="review"
          />
        </div>
      </section>

      <aside class="flex min-h-0 flex-col border-l border-line" :aria-label="t('office.openOrder')">
        <div v-if="selected" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5" @focusin="onDetailFocus">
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
            @click="goToLook"
          >
            {{ t('office.review') }}
          </button>
          <button
            v-else-if="selected.status === 'sent'"
            type="button"
            class="pressable flex min-h-13 w-full items-center justify-center rounded-xl bg-brand px-6 text-lg font-bold text-on-brand active:bg-brand-press disabled:bg-well disabled:text-faint"
            :disabled="office.confirming.value === selected.reference || !office.online.value"
            :aria-label="office.confirming.value === selected.reference || orderHasChanges(selected) ? undefined : t('office.confirmNext')"
            @click="confirm(selected.reference)"
          >
            <template v-if="office.confirming.value === selected.reference">{{ t('office.confirming') }}</template>
            <!-- The arrow says "and next": confirming moves to the next order, as on the phone. -->
            <template v-else>
              {{ orderHasChanges(selected) ? t('office.confirmWithChanges') : t('office.confirmShort') }}
              <AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" />
            </template>
          </button>
          <p v-else class="flex min-h-13 items-center justify-center gap-2">
            <OfficeStatusChip :status="selected.status" />
          </p>
        </div>
      </aside>
    </div>
  </OfficeLayout>
</template>
