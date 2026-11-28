<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { cancelAsked } from '@core/cancelRequest'

import type { IsoDate } from '@core/ordering'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import AsyncRegion from '@/shared/AsyncRegion.vue'
import SwipePager from '@/shared/SwipePager.vue'
import { filterOrders, isLate, needsALook, progress, sortOrders } from '../components/inbox'
import OfficeLayout from './OfficeLayout.vue'
import OrderActions from '../components/OrderActions.vue'
import OrderTotal from '../components/OrderTotal.vue'
import OrderDetail from '../components/OrderDetail.vue'
import type { OfficeOrder } from '../../model'
import { useLineEditing } from './useLineEditing'
import { useOffice } from './useOffice'

/**
 * The phone: "Confirm and next". The next order to confirm fills the screen, in
 * the same order of work as the desk table; Confirm and next sits under the thumb.
 * Skip, or a swipe left, goes to the next order, and a swipe right back to the one before; the
 * queue ends at its last order. All orders is one tap away.
 */
const { t, locale } = useI18n()
const office = useOffice()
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

const day = computed(() => (office.session.data.value ? progress(office.all.value, office.session.data.value.today, office.session.data.value.timeZone) : undefined))
const percent = computed(() => (day.value && day.value.total > 0 ? (day.value.confirmed / day.value.total) * 100 : 0))

const pager = useTemplateRef('pager')
/** While an order slides in, Invoice and Skip wait: they act on the order that comes to rest. */
const turning = ref(false)
/** Skip goes to the next order; the queue ends at its last. */
const hasNext = computed(() => index.value >= 0 && index.value < queue.value.length - 1)
/** A turn heads for another order (a swipe, or Skip): it is the one on screen now. The page stays where it is: nothing else moves while it turns. */
function show(reference: string) {
  shown.value = reference
}

async function confirmNext() {
  if (!current.value) return
  const ok = await office.confirmOne(current.value.reference)
  if (ok) window.scrollTo({ top: 0 })
}

/** With its new day the order takes its new place, and the next one fills the screen from the top. */
async function moveDay(order: OfficeOrder, day: IsoDate) {
  if (await office.moveDay(order, day)) window.scrollTo({ top: 0 })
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

    <div class="mx-auto max-w-3xl px-4 py-5 max-sm:px-2 max-sm:py-2 @max-[22rem]/app:px-3">
      <AsyncRegion :region="office.region.value" shape="detail" @retry="office.retry">
        <div v-if="day && day.total > 0" class="ui-card mb-5 rounded-lg p-4 max-sm:mb-2 max-sm:p-2.5">
          <p class="tabular text-sm font-semibold text-muted">
            {{ t('office.progress', { confirmed: day.confirmed, total: day.total }) }}
          </p>
          <div
            class="mt-1.5 h-2 overflow-hidden rounded-lg bg-well"
            role="progressbar"
            :aria-valuenow="day.confirmed"
            aria-valuemin="0"
            :aria-valuemax="day.total"
            :aria-label="t('office.progress', { confirmed: day.confirmed, total: day.total })"
          >
            <div class="h-full rounded-lg bg-brand" :style="{ width: `${percent}%` }" />
          </div>
          <!-- Confirm all, from the queue: it opens the Ready list, where the button follows the orders it confirms. -->
          <RouterLink
            v-if="readyCount > 1"
            :to="{ name: 'office-all', query: { view: 'ready' } }"
            class="raised pressable mt-3 flex min-h-11 items-center justify-between gap-2 rounded-lg border border-brand-edge px-3 font-normal hc:font-semibold text-brand-text active:bg-brand-tint"
          >
            <span>{{ t('office.readyToConfirm', readyCount) }}</span>
            <AppIcon name="chevron-right" :size="20" class="shrink-0" />
          </RouterLink>
        </div>

        <h2 class="sr-only">{{ t('office.nextToConfirm') }}</h2>
        <!-- Swiped between as pages turn; past the last comes the first again. -->
        <SwipePager
          v-if="current"
          ref="pager"
          class="-mx-1"
          :items="queue"
          :key-of="(order) => order.reference"
          :current="current.reference"
          @change="show"
          @turning="turning = $event"
        >
          <template #default="{ item, active }">
            <OrderDetail
              class="ui-card rounded-lg p-5 max-sm:p-3 @max-[22rem]/app:p-4"
              :order="item"
              :delivery-label="office.deliveryLabel(item.deliveryDate)"
              :today="office.today.value"
              :day-move="office.dayMove.value"
              :editing="editing"
              @move="active && moveDay(item, $event)"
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
      <OrderTotal :order="current" />
      <!-- "Confirm without price" needs its line: where it cannot share it, Skip goes below. -->
      <div class="flex gap-2" :class="cancelAsked(current) ? 'flex-col-reverse' : needsALook(current) ? '@max-[20rem]/app:flex-col-reverse' : ''">
        <button
          v-if="hasNext"
          type="button"
          :disabled="turning"
          class="raised pressable min-h-13 rounded-lg border border-key-edge bg-key px-3.5 font-normal hc:font-semibold active:bg-tap"
          @click="pager?.next()"
        >
          {{ t('office.skip') }}
        </button>
        <OrderActions
          class="min-w-0 flex-1"
          :order="current"
          :late="isLate(current, office.today.value)"
          :confirming="office.confirming.value === current.reference"
          :disabled="!office.online.value || turning"
          :answering="office.answering.value"
          :answer-failed="office.answerFailed.value"
          :undoing="office.undoing.value"
          @confirm="confirmNext"
          @answer="office.answerCancel(current, $event)"
          @undo="office.undo({ references: [current.reference], label: office.orderLabel(current) })"
        />
      </div>
    </template>
  </OfficeLayout>
</template>
