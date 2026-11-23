<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { orderHasChanges } from '@core/orderChanges'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { filterOrders, isLate, needsALook, progress, sortOrders } from '../components/inbox'
import { useReview } from '../components/review'
import OfficeLayout from '../components/OfficeLayout.vue'
import OrderDetail from '../components/OrderDetail.vue'
import { useOffice } from './useOffice'

/**
 * The phone: "Confirm and next". The next order to confirm fills the screen, in
 * the same order of work as the desk table; Confirm and next sits under the thumb.
 * Skip moves an order to the back of today's queue; All orders is one tap away.
 */
const { t, locale } = useI18n()
const office = useOffice()
const { needsReview, goToLook } = useReview()
const readyCount = computed(() => filterOrders(office.all.value, 'ready', office.today.value).length)

const queue = computed(() =>
  sortOrders(
    // Every new order, ready or not: the queue goes through them one at a time.
    office.all.value.filter((order) => order.status === 'sent'),
    { key: 'work', direction: 'asc' },
    locale.value as AppLocale,
    office.today.value,
  ),
)

const skipped = ref<string[]>([])
const current = computed(
  () => queue.value.find((order) => !skipped.value.includes(order.reference)) ?? queue.value[0],
)

const day = computed(() => (office.today.value ? progress(office.all.value, office.today.value) : undefined))
const percent = computed(() => (day.value && day.value.total > 0 ? (day.value.confirmed / day.value.total) * 100 : 0))

function skip() {
  if (!current.value) return
  const reference = current.value.reference
  // Once every order has been skipped, the queue starts over from the top.
  const everyOtherSkipped = queue.value.every((order) => order.reference === reference || skipped.value.includes(order.reference))
  skipped.value = everyOtherSkipped ? [] : [...skipped.value, reference]
  window.scrollTo({ top: 0 })
}

async function confirmNext() {
  if (!current.value) return
  const ok = await office.confirmOne(current.value.reference)
  if (ok) window.scrollTo({ top: 0 })
}
</script>

<template>
  <OfficeLayout :title="t('office.title')">
    <template #actions>
      <RouterLink
        :to="{ name: 'office-all' }"
        class="pressable flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold active:bg-bar-press"
        :aria-label="t('office.allOrders')"
      >
        {{ t('office.allShort') }}
      </RouterLink>
    </template>

    <div class="px-4 py-4">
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
      <template v-else>
        <div v-if="day && day.total > 0" class="mb-5">
          <p class="tabular text-sm font-semibold text-muted">
            {{ t('office.progress', { confirmed: day.confirmed, total: day.total }) }}
          </p>
          <div
            class="mt-1.5 h-2 overflow-hidden rounded-full bg-well"
            role="progressbar"
            :aria-valuenow="day.confirmed"
            aria-valuemin="0"
            :aria-valuemax="day.total"
            :aria-label="t('office.progress', { confirmed: day.confirmed, total: day.total })"
          >
            <div class="h-full rounded-full bg-brand" :style="{ width: `${percent}%` }" />
          </div>
          <!-- Confirm all, from the queue: it opens the Ready list, where the button follows the orders it confirms. -->
          <RouterLink
            v-if="readyCount > 1"
            :to="{ name: 'office-all', query: { view: 'ready' } }"
            class="pressable mt-3 flex min-h-11 items-center justify-between gap-2 rounded-lg border border-brand px-3 font-semibold text-brand-text active:bg-brand-tint"
          >
            <span>{{ t('office.readyToConfirm', readyCount) }}</span>
            <AppIcon name="chevron-right" :size="20" class="shrink-0" />
          </RouterLink>
        </div>

        <h2 class="sr-only">{{ t('office.nextToConfirm') }}</h2>
        <OrderDetail
          v-if="current"
          :key="current.reference"
          :order="current"
          :delivery-label="office.deliveryLabel(current.deliveryDate, 'long')"
          :late="isLate(current, office.today.value)"
        />
        <div v-else class="py-12 text-center">
          <span class="mx-auto flex size-14 items-center justify-center rounded-full bg-ok-tint text-ok">
            <AppIcon name="check" :size="30" />
          </span>
          <p class="mt-4 text-lg font-semibold">{{ t('office.allCaughtUp') }}</p>
          <RouterLink
            :to="{ name: 'office-all' }"
            class="pressable mt-5 inline-flex min-h-12 items-center rounded-xl border border-line-strong px-5 font-semibold active:bg-well"
          >
            {{ t('office.allOrders') }}
          </RouterLink>
        </div>
      </template>
    </div>

    <template v-if="current" #bar>
      <div class="flex gap-3">
        <button
          v-if="queue.length > 1"
          type="button"
          class="pressable min-h-13 rounded-xl border border-line-strong px-5 font-semibold active:bg-well"
          @click="skip"
        >
          {{ t('office.skip') }}
        </button>
        <!-- Review first: an order that needs a look takes the office to its line before it can be confirmed. -->
        <button
          v-if="needsReview(current)"
          type="button"
          class="pressable flex min-h-13 flex-1 items-center justify-center rounded-xl bg-waiting px-5 text-lg font-bold text-ground active:opacity-90"
          @click="goToLook(current.reference)"
        >
          {{ t('office.review') }}
        </button>
        <button
          v-else
          type="button"
          class="pressable flex min-h-13 flex-1 items-center justify-center rounded-xl px-5 text-lg font-bold disabled:bg-well disabled:text-faint"
          :class="needsALook(current) ? 'bg-waiting text-ground active:opacity-90' : 'bg-brand text-on-brand active:bg-brand-press'"
          :disabled="office.confirming.value === current.reference || !office.online.value"
          :aria-label="office.confirming.value === current.reference || needsALook(current) ? undefined : t('office.confirmNext')"
          @click="confirmNext"
        >
          <template v-if="office.confirming.value === current.reference">{{ t('office.confirming') }}</template>
          <!-- The arrow says "and next". A phone has room only for the short label; a tablet says the order was changed. -->
          <template v-else-if="needsALook(current)">{{ t('office.confirmWithoutPrice') }}<AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" /></template>
          <template v-else>
            <span v-if="orderHasChanges(current)" class="max-sm:hidden">{{ t('office.confirmWithChanges') }}</span>
            <span :class="orderHasChanges(current) ? 'sm:hidden' : ''">{{ t('office.confirmShort') }}</span>
            <AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" />
          </template>
        </button>
      </div>
    </template>
  </OfficeLayout>
</template>
