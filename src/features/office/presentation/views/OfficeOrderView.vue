<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import AppIcon from '@/shared/AppIcon.vue'
import type { AppLocale } from '@/shared/i18n'
import { printPdf } from '@/shared/printPdf'
import { useDesk } from '@/shared/useDesk'
import { isLate, nextToConfirm, sortOrders } from '../components/inbox'
import OfficeLayout from './OfficeLayout.vue'
import OrderActions from '../components/OrderActions.vue'
import OrderTotal from '../components/OrderTotal.vue'
import OrderDetail from '../components/OrderDetail.vue'
import { useInvoice } from './useInvoice'
import { useLineEditing } from './useLineEditing'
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
const desk = useDesk()

watch(desk, (wide) => wide && router.replace({ name: 'office-inbox', query: { order: props.reference } }), {
  immediate: true,
})

const order = computed(() => office.all.value.find((item) => item.reference === props.reference))
const editing = useLineEditing(order)
const invoice = useInvoice(order)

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
    <!-- A phone prints from its own viewer: inside a page it would print only the first copy. -->
    <template v-if="invoice.state.value?.kind === 'ready'" #actions>
      <a
        :href="invoice.state.value.url"
        target="_blank"
        rel="noopener"
        class="pressable flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-bar-press"
        :aria-label="t('office.invoice.printNumber', { number: invoice.state.value.number })"
      >
        <AppIcon name="printer" :size="22" />
      </a>
    </template>
    <div class="mx-auto max-w-3xl px-4 py-4 max-sm:px-2 max-sm:py-2 @max-[22rem]/app:px-3">
      <p v-if="office.loading.value" class="py-10 text-center text-muted" role="status">{{ t('office.loading') }}</p>
      <div v-else-if="office.failed.value" class="py-10 text-center" role="alert">
        <p class="font-semibold">{{ t('order.loadFailed') }}</p>
        <button
          type="button"
          class="pressable mt-3 h-11 rounded-lg border border-key-edge bg-key px-5 font-normal hc:font-semibold active:bg-tap"
          @click="office.retry"
        >
          {{ t('order.retry') }}
        </button>
      </div>
      <OrderDetail
        v-else-if="order"
        class="ui-card rounded-lg p-5 max-sm:p-3 @max-[22rem]/app:p-4"
        :order="order"
        :delivery-label="office.deliveryLabel(order.deliveryDate)"
        :today="office.today.value"
        :day-move="office.dayMove.value"
        :editing="editing"
        number-in-title
        @move="office.moveDay(order, $event)"
      />
      <p v-else class="py-10 text-center text-muted">{{ t('office.notFound') }}</p>
    </div>

    <template v-if="order" #bar>
      <!-- The invoice's button says the total itself. -->
      <OrderTotal v-if="!invoice.state.value" :order="order" />
      <OrderActions
        :order="order"
        :late="isLate(order, office.today.value)"
        :confirming="office.confirming.value === order.reference"
        :disabled="!office.online.value"
        :answering="office.answering.value"
        :answer-failed="office.answerFailed.value"
        :undoing="office.undoing.value"
        :invoice="invoice.state.value"
        @confirm="confirm(order.reference)"
        @answer="office.answerCancel(order, $event)"
        @undo="office.undo({ references: [order.reference], label: office.orderLabel(order) })"
        @print="printPdf"
        @retry-invoice="invoice.retry"
      />
    </template>
  </OfficeLayout>
</template>
