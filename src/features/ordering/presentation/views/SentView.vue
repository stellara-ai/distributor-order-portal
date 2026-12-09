<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useRouter } from 'vue-router'

import { summarizeSentOrder } from '@core/ordering'

import DeliveryTimeText from '@/shared/DeliveryTimeText.vue'
import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'
import { useHistoryQuery } from '../../data/queries'
import { useRegion } from '@/shared/region'
import RegionNotice from '@/shared/RegionNotice.vue'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from './OrderLayout.vue'
import { useOrder } from './useOrder'
import { useReload } from './useReload'
import { useSmsWelcome } from '@/shared/notificationChoices'

const props = defineProps<{ reference: string }>()

const { t } = useI18n()
const router = useRouter()
const format = useFormat()
const order = useOrder()
const retry = useReload()
const history = useHistoryQuery(order.locationId)
// The orders wait on the session: if it never arrived, they never will.
const { region } = useRegion(order.session, history)
const failed = computed(() => region.value.state === 'error')

/** The one-time question about text messages, asked once an order is in: the moment a text about it is worth having. */
const smsWelcome = useSmsWelcome()

const sent = computed(() => history.data.value?.find((item) => item.reference === props.reference))
const summary = computed(() => (sent.value ? summarizeSentOrder(sent.value) : undefined))

function change() {
  if (sent.value && order.startChange(sent.value)) router.push({ name: 'order-review' })
}
</script>

<template>
  <!-- The heading below already says the order went through; the bar's title is for screen readers only. -->
  <OrderLayout :title="sent?.chefChange ? t('order.change.savedTitle') : t('order.sentTitle')" title-hidden one-order>
    <RegionNotice class="mx-3 mt-2 max-sm:mx-1.5 sm:mx-0" :region="region" @retry="retry" />
    <ListStatus v-if="region.state === 'loading' || failed" :failed="failed" @retry="retry" />
    <section v-else-if="sent && summary" class="mx-auto max-w-lg px-4 py-8 text-center" role="status">
      <span class="ui-check-in mx-auto flex size-16 items-center justify-center rounded-lg bg-ok-tint text-ok">
        <AppIcon name="check" :size="36" />
      </span>
      <h2 class="mt-4 text-2xl font-bold">{{ sent.chefChange ? t('order.change.savedHeading') : t('order.sentHeading') }}</h2>
      <!-- The location and the day on lines of their own, so a long location name never runs into the day. -->
      <p class="mt-2 text-lg font-semibold break-words">{{ order.location.value?.name }}</p>
      <p class="text-lg">{{ t('order.sentDay', { day: format.day(sent.deliveryDate) }) }}</p>
      <p class="mx-auto mt-2 max-w-sm text-balance text-muted">{{ t('order.sentNext') }}</p>
      <dl class="mx-auto mt-6 grid max-w-xs grid-cols-[auto_auto] gap-x-4 gap-y-2 text-left">
        <template v-if="sent.deliveryTime">
          <dt class="text-muted">{{ t('deliveryTime.label') }}</dt>
          <dd class="text-right font-semibold"><DeliveryTimeText :time="sent.deliveryTime" /></dd>
        </template>
        <dt class="text-muted">{{ t('order.reference') }}</dt>
        <dd class="tabular text-right font-semibold">{{ sent.reference }}</dd>
        <dt class="text-muted">{{ t('order.summary.productsLabel') }}</dt>
        <dd class="tabular text-right font-semibold">{{ format.quantity(summary.productCount * 1000) }}</dd>
        <dt class="text-muted">{{ t('order.summary.total') }}</dt>
        <dd class="tabular text-right text-xl font-bold">{{ format.money(summary.total) }}</dd>
      </dl>
      <p v-if="summary.unpricedCount > 0 || sent.requests.length > 0" class="mt-4 text-sm text-muted">
        {{ t('order.sentPricing') }}
      </p>
      <!-- Part of the order, above the ways to leave: it is the one button here that lasts only until the office confirms. -->
      <div v-if="order.canStartChange(sent)" class="mt-6">
        <button
          type="button"
          class="raised pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-brand-edge bg-chosen px-6 font-normal hc:font-semibold text-brand-text active:bg-brand-tint"
          @click="change"
        >
          <AppIcon name="edit" :size="20" />
          <span>{{ t('order.change.start') }}</span>
        </button>
        <p class="mt-2 text-sm text-muted">{{ t('order.change.until') }}</p>
      </div>
      <div class="mt-8 flex flex-col gap-3">
        <RouterLink
          :to="{ name: 'order-usual' }"
          class="raised pressable flex h-13 items-center justify-center rounded-lg bg-brand px-6 text-base font-normal hc:font-semibold text-on-brand active:bg-brand-press"
        >
          {{ t('order.backToUsual') }}
        </RouterLink>
        <RouterLink
          :to="{ name: 'order-history' }"
          class="raised pressable flex h-12 items-center justify-center rounded-lg border border-key-edge bg-key px-6 font-normal hc:font-semibold active:bg-tap"
        >
          {{ t('order.seeOrders') }}
        </RouterLink>
      </div>
    </section>
    <p v-else class="px-4 py-12 text-center">{{ t('order.sentMissing') }}</p>
    <div v-if="sent && smsWelcome" class="mx-auto w-full max-w-lg pb-6"><component :is="smsWelcome" /></div>
  </OrderLayout>
</template>
