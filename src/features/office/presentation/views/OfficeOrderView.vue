<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { orderHasChanges } from '@core/orderChanges'

import type { AppLocale } from '@/shared/i18n'
import AppIcon from '@/shared/AppIcon.vue'
import { useDesk } from '@/shared/useDesk'
import { isLate, needsALook, nextToConfirm, sortOrders } from '../components/inbox'
import { useReview } from '../components/review'
import OfficeLayout from '../components/OfficeLayout.vue'
import OfficeStatusChip from '../components/OfficeStatusChip.vue'
import OrderDetail from '../components/OrderDetail.vue'
import { useOffice } from './useOffice'

/**
 * One order on a phone or tablet, opened from All orders, with Confirm under the thumb.
 * Confirming opens the next order waiting, in the list's order, or goes back to the
 * list when none is left. A desk opens it beside the table.
 */
const props = defineProps<{ reference: string }>()

const { t, locale } = useI18n()
const router = useRouter()
const office = useOffice()
const { needsReview, goToLook } = useReview()
const desk = useDesk()

watch(desk, (wide) => wide && router.replace({ name: 'office-inbox', query: { order: props.reference } }), {
  immediate: true,
})

const order = computed(() => office.all.value.find((item) => item.reference === props.reference))

async function confirm(reference: string) {
  // Worked out before the list refreshes, so "next" is next in the list as it was shown.
  const listed = sortOrders(office.all.value, { key: 'work', direction: 'asc' }, locale.value as AppLocale, office.today.value)
  const next = nextToConfirm(listed, reference)
  const ok = await office.confirmOne(reference)
  if (!ok || reference !== props.reference) return
  if (next) router.replace({ name: 'office-order', params: { reference: next.reference } })
  else router.push({ name: 'office-all' })
}
</script>

<template>
  <OfficeLayout :title="t('office.orderRef', { reference })" :back="{ name: 'office-all' }">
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
      <OrderDetail
        v-else-if="order"
        :order="order"
        :delivery-label="office.deliveryLabel(order.deliveryDate, 'long')"
        :late="isLate(order, office.today.value)"
      />
      <p v-else class="py-10 text-center text-muted">{{ t('office.notFound') }}</p>
    </div>

    <template v-if="order" #bar>
      <!-- Review first: an order that needs a look takes the office to its line before it can be confirmed. -->
      <button
        v-if="order.status === 'sent' && needsReview(order)"
        type="button"
        class="pressable flex min-h-13 w-full items-center justify-center rounded-xl bg-waiting px-5 text-lg font-bold text-ground active:opacity-90"
        @click="goToLook(order.reference)"
      >
        {{ t('office.review') }}
      </button>
      <button
        v-else-if="order.status === 'sent'"
        type="button"
        class="pressable flex min-h-13 w-full items-center justify-center rounded-xl px-5 text-lg font-bold disabled:bg-well disabled:text-faint"
        :class="needsALook(order) ? 'bg-waiting text-ground active:opacity-90' : 'bg-brand text-on-brand active:bg-brand-press'"
        :disabled="office.confirming.value === order.reference || !office.online.value"
        :aria-label="office.confirming.value === order.reference || needsALook(order) ? undefined : t('office.confirmNext')"
        @click="confirm(order.reference)"
      >
        <template v-if="office.confirming.value === order.reference">{{ t('office.confirming') }}</template>
        <!-- The arrow says "and next". A phone has room only for the short label; a tablet says the order was changed. -->
        <template v-else-if="needsALook(order)">{{ t('office.confirmWithoutPrice') }}<AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" /></template>
        <template v-else>
          <span v-if="orderHasChanges(order)" class="max-sm:hidden">{{ t('office.confirmWithChanges') }}</span>
          <span :class="orderHasChanges(order) ? 'sm:hidden' : ''">{{ t('office.confirmShort') }}</span>
          <AppIcon name="chevron-right" class="-mr-1 ml-1 shrink-0" />
        </template>
      </button>
      <p v-else class="flex min-h-13 items-center justify-center">
        <OfficeStatusChip :status="order.status" :delivered-at="order.deliveredAt" />
      </p>
    </template>
  </OfficeLayout>
</template>
