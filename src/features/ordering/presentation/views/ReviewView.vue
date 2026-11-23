<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import type { DeliveryTimeChoice } from '@core/delivery'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'
import { useHistoryQuery, useSubmitOrder } from '../../data/queries'
import ColumnHeader from '../components/ColumnHeader.vue'
import ConfirmLocationDialog from '../components/ConfirmLocationDialog.vue'
import DeliveryDayPicker from '../components/DeliveryDayPicker.vue'
import DeliveryTimePicker from '../components/DeliveryTimePicker.vue'
import { ordersDueOn } from './history'
import { useConnection } from '@/shared/connection'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from '../components/OrderLayout.vue'
import ProductRow from '../components/ProductRow.vue'
import RequestRow from '../components/RequestRow.vue'
import { useSendState } from './sendState'
import { useOrder } from './useOrder'
import { useReload } from './useReload'

const { t } = useI18n()
const router = useRouter()
const format = useFormat()
const { fullText } = useDeliveryTime()
const order = useOrder()
const retry = useReload()
const online = useConnection()
const submit = useSubmitOrder()
const sendState = useSendState(order)

const editing = ref<string>()

const loading = computed(() => order.session.isPending.value || order.catalog.isPending.value)
const failed = computed(() => order.session.isError.value || order.catalog.isError.value)

const note = computed({
  get: () => order.draft.value?.note ?? '',
  set: (value: string) => order.locationId.value && order.drafts.setNote(order.locationId.value, value),
})

/**
 * Orders the office already has for the chosen day. Another one would be a delivery
 * of its own, so the screen says so and the button reads "Send another": two
 * cooks, or one who forgot, should not double a delivery without seeing it.
 */
const history = useHistoryQuery(order.locationId)
const sameDay = computed(() => ordersDueOn(history.data.value ?? [], order.deliveryDate.value))
const latestSameDay = computed(() => sameDay.value[0])
const daysWithOrders = computed(
  () => new Set((history.data.value ?? []).filter((past) => past.status !== 'delivered').map((past) => past.deliveryDate)),
)

// While a send is unresolved the frame says so beside the button; the button follows it.
const actionLabel = computed(() => {
  if (sendState.state.value === 'sending') return t('order.sending')
  if (sendState.state.value === 'checking') return t('order.checking')
  if (sendState.state.value === 'checkFailed') return t('order.checkAgain')
  return sameDay.value.length > 0 ? t('order.sendAnother') : t('order.send')
})

const busy = computed(() => sendState.state.value === 'sending' || sendState.state.value === 'checking')

// While a send is being settled, its own notice says there is no connection.
const hint = computed(() => {
  if (sendState.locked.value) return undefined
  if (!online.value) return t('order.sendOffline')
  return order.deliveryTimeLost.value ? t('deliveryTime.goneHint') : undefined
})

const confirmDialog = ref<InstanceType<typeof ConfirmLocationDialog>>()

/**
 * The main button: asks again when the check itself failed; otherwise sends. People who
 * can order for several locations confirm the location first. A locked order is never sent again.
 */
function send() {
  if (sendState.state.value === 'checkFailed') return void sendState.check()
  if (sendState.locked.value) return
  if (order.locations.value.length > 1) confirmDialog.value?.open()
  else sendNow()
}

function sendNow() {
  const locationId = order.locationId.value
  const draft = order.draft.value
  const deliveryDate = order.deliveryDate.value
  if (!locationId || !draft || !deliveryDate || order.isEmpty.value || order.deliveryTimeLost.value || sendState.locked.value) return
  // Locked from here until the office is known to have it, or known not to.
  sendState.begin(locationId)
  submit.mutate(
    {
      submitKey: draft.submitKey,
      locationId,
      deliveryDate,
      deliveryTime: draft.deliveryTime,
      note: draft.note.trim(),
      lines: order.lines.value.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      requests: order.orderedRequests.value.map((request) => ({ ...request })),
    },
    {
      onSuccess: (sent) => {
        order.drafts.clear(locationId)
        router.replace({ name: 'order-sent', params: { reference: sent.reference } })
      },
    },
  )
}

function closeRequest(requestId: string) {
  editing.value = undefined
  order.finishRequest(requestId)
}

/** The order's products, plus one being typed at zero, so its row does not vanish under the finger. */
const shownLines = computed(() => {
  const typing = editing.value
  if (!typing || order.lines.value.some((line) => line.product.id === typing)) return order.lines.value
  const product = order.productsById.value.get(typing)
  if (!product) return order.lines.value
  const catalogOrder = order.catalog.data.value?.products.map((item) => item.id) ?? []
  return [...order.lines.value, { product, quantity: 0 }].sort(
    (a, b) => catalogOrder.indexOf(a.product.id) - catalogOrder.indexOf(b.product.id),
  )
})

/** The office may offer no times; then there is nothing to ask, unless a time chosen before must be replaced. */
const asksForTime = computed(
  () => order.deliveryPeriodChoices.value.length > 0 || order.exactTimeChoices.value.length > 0 || order.deliveryTimeLost.value,
)

function chooseTime(time: DeliveryTimeChoice | null) {
  if (order.locationId.value) order.drafts.setDeliveryTime(order.locationId.value, time)
}

function chooseDay(day: string) {
  if (order.locationId.value) order.drafts.setDeliveryDate(order.locationId.value, day)
}
</script>

<template>
  <OrderLayout
    :title="t('order.reviewTitle')"
    :back="{ name: 'order-usual' }"
    :action-label="actionLabel"
    :action-disabled="order.isEmpty.value || !online || (order.deliveryTimeLost.value && !sendState.locked.value)"
    :action-busy="busy"
    :action-hint="hint"
    :action-detail="order.location.value?.name"
    @action="send"
  >
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <div v-else-if="order.isEmpty.value && editing === undefined" class="px-4 py-12 text-center desk:px-0">
      <p class="text-lg font-semibold">{{ t('order.reviewEmpty') }}</p>
      <RouterLink
        :to="{ name: 'order-usual' }"
        class="pressable mt-4 inline-flex h-12 items-center rounded-xl bg-brand px-6 font-bold text-on-brand active:bg-brand-press"
      >
        {{ t('order.backToUsual') }}
      </RouterLink>
    </div>
    <template v-else>
      <section class="border-b border-line px-4 py-4 desk:px-0" aria-labelledby="delivery-heading">
        <p class="text-sm font-bold tracking-wide text-muted uppercase">{{ t('order.deliveryTo') }}</p>
        <h2 id="delivery-heading" class="mt-1 text-2xl leading-tight font-bold [overflow-wrap:anywhere]">
          {{ order.location.value?.name }}
        </h2>
        <p class="text-sm text-muted [overflow-wrap:anywhere]">{{ order.location.value?.clientName }}</p>
        <p class="mt-4 text-sm font-bold tracking-wide text-muted uppercase">{{ t('order.deliveryDay') }}</p>
        <DeliveryDayPicker
          v-if="order.session.data.value && order.deliveryDate.value"
          class="mt-2"
          :choices="order.deliveryChoices.value"
          :chosen="order.deliveryDate.value"
          :today="order.session.data.value.today"
          :delivery-weekdays="order.session.data.value.deliveryWeekdays"
          :days-with-orders="daysWithOrders"
          :locked="sendState.locked.value"
          @choose="chooseDay"
        />
        <div
          v-if="latestSameDay && order.deliveryDate.value"
          class="mt-3 flex items-start gap-2 rounded-lg bg-waiting-tint px-3 py-2.5 text-sm text-waiting"
          role="status"
        >
          <AppIcon name="alert" :size="20" class="mt-0.5" />
          <div class="min-w-0 flex-1">
            <p class="font-semibold">
              {{
                sameDay.length === 1
                  ? t('order.sameDay.one', { reference: latestSameDay.reference, day: format.day(order.deliveryDate.value) })
                  : t('order.sameDay.many', { count: sameDay.length, day: format.day(order.deliveryDate.value) })
              }}
            </p>
            <p>{{ t('order.sameDay.another') }}</p>
            <RouterLink
              :to="{ name: 'order-history', query: { order: latestSameDay.reference } }"
              class="pressable inline-flex min-h-11 items-center font-bold underline underline-offset-4"
            >
              {{ t('order.sameDay.see', { reference: latestSameDay.reference }) }}
            </RouterLink>
          </div>
        </div>
        <template v-if="asksForTime">
          <DeliveryTimePicker
            class="mt-4"
            :chosen="order.deliveryTimeLost.value ? undefined : (order.draft.value?.deliveryTime ?? null)"
            :periods="order.deliveryPeriodChoices.value"
            :exact-times="order.exactTimeChoices.value"
            :locked="sendState.locked.value"
            @choose="chooseTime"
          />
          <p
            v-if="order.deliveryTimeLost.value"
            class="mt-3 flex items-start gap-2 rounded-lg bg-waiting-tint px-3 py-2.5 text-sm font-semibold text-waiting"
            role="status"
          >
            <AppIcon name="alert" :size="20" />
            <span>{{ t('deliveryTime.gone') }}</span>
          </p>
        </template>
      </section>

      <ColumnHeader v-if="shownLines.length > 0" />
      <ul>
        <ProductRow
          v-for="line in shownLines"
          :key="line.product.id"
          :product="line.product"
          :quantity="line.quantity"
          :usual-quantity="order.usualQuantities.value.get(line.product.id)"
          :editing="editing === line.product.id"
          :show-photo="order.showPhotos.value"
          @change="order.setQuantity(line.product.id, $event)"
          @edit="editing = line.product.id"
          @close="editing = undefined"
        />
      </ul>

      <section v-if="order.requests.value.length > 0" class="mt-2">
        <h2 class="bg-brand-tint px-4 py-1.5 text-xs font-bold tracking-wide uppercase desk:px-3">
          {{ t('order.request.heading') }}
        </h2>
        <ul>
          <RequestRow
            v-for="request in order.requests.value"
            :key="request.id"
            :request="request"
            :editing="editing === request.id"
            @change="order.setRequestQuantity(request.id, $event, editing === request.id)"
            @edit="editing = request.id"
            @close="closeRequest(request.id)"
          />
        </ul>
      </section>

      <p
        v-if="order.summary.value.unpricedCount > 0"
        class="mx-4 mt-4 flex items-start gap-2 rounded-lg bg-waiting-tint px-3 py-2 text-sm text-waiting desk:mx-0"
      >
        <AppIcon name="alert" :size="20" />
        <span>{{ t('order.summary.unpricedNote', order.summary.value.unpricedCount) }}</span>
      </p>

      <label class="mt-4 block px-4 desk:px-0">
        <span class="text-sm font-bold tracking-wide text-muted uppercase">{{ t('order.noteLabel') }}</span>
        <textarea
          v-model="note"
          rows="3"
          maxlength="500"
          class="mt-2 block w-full rounded-xl border border-line-strong px-3 py-2 text-base focus:outline-none focus-visible:ring-3 focus-visible:ring-brand-text disabled:opacity-60"
          :disabled="sendState.locked.value"
          :placeholder="t('order.notePlaceholder')"
        />
      </label>

      <ConfirmLocationDialog
        v-if="order.location.value && order.deliveryDate.value"
        ref="confirmDialog"
        :location="order.location.value"
        :delivery-day="format.day(order.deliveryDate.value, 'long')"
        :delivery-time="order.deliveryTime.value ? fullText(order.deliveryTime.value) : undefined"
        :product-count="order.summary.value.productCount + order.orderedRequests.value.length"
        :total="order.summary.value.total"
        @confirm="sendNow"
      />
    </template>
  </OrderLayout>
</template>
