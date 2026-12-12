<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import type { DeliveryTimeChoice } from '@core/delivery'

import { useDeliveryTime } from '@/shared/deliveryTime'
import { isNotAllowed } from '@/shared/notAllowed'
import { useFormat } from '@/shared/format'
import AppIcon from '@/shared/AppIcon.vue'
import { useHistoryQuery, useSendOrder } from '../../data/queries'
import ColumnHeader from '../components/ColumnHeader.vue'
import CancelRequestDialog from '../components/CancelRequestDialog.vue'
import CheckoutPanel from '../components/CheckoutPanel.vue'
import ConfirmLocationDialog from '../components/ConfirmLocationDialog.vue'
import DeliveryFold from '../components/DeliveryFold.vue'
import DeliveryDayPicker from '../components/DeliveryDayPicker.vue'
import DeliveryTimePicker from '../components/DeliveryTimePicker.vue'
import FavoriteButton from '../components/FavoriteButton.vue'
import FavoriteFrom from '../components/FavoriteFrom.vue'
import { sayTime } from '../components/scheduleWords'
import { useHeldNote } from './changeOrder'
import { isOpen, ordersDueOn } from './history'
import { useConnection } from '@/shared/connection'
import { useDesk } from '@/shared/useDesk'
import { useRegion } from '@/shared/region'
import RegionNotice from '@/shared/RegionNotice.vue'
import ListStatus from '../components/ListStatus.vue'
import OrderLayout from './OrderLayout.vue'
import ProductRow from '../components/ProductRow.vue'
import RequestRow from '../components/RequestRow.vue'
import SameDayNotice from '../components/SameDayNotice.vue'
import WentOutBanner from '../components/WentOutBanner.vue'
import { useSendState } from './sendState'
import { useCancelRequest } from './useCancelRequest'
import { useListBefore } from './useListBefore'
import { useOrder } from './useOrder'
import { useReload } from './useReload'

const { t, locale } = useI18n()
const router = useRouter()
const format = useFormat()
const { fullText, shortText } = useDeliveryTime()
const order = useOrder()
const backTo = useListBefore()
const retry = useReload()
const online = useConnection()
const desk = useDesk()
const submit = useSendOrder()
const sendState = useSendState(order)
const heldNote = useHeldNote(order)
const cancel = useCancelRequest(order)
/** A change that leaves nothing on the order asks to cancel it instead of saving. */
const asksToCancel = computed(() => order.change.value !== undefined && order.isEmpty.value && cancel.canAsk(order.changing.value))
/** Nothing here can change while a send is settled, nor once the office confirmed the order being changed. */
const held = sendState.held

const layout = ref<InstanceType<typeof OrderLayout>>()
/** Stopping today's send on its own of the favorite the order came from. */
const stopping = ref(false)
const stopFailed = ref(false)
async function stopToday() {
  stopping.value = true
  stopFailed.value = false
  try {
    await layout.value?.stopToday()
  } catch {
    stopFailed.value = true
  } finally {
    stopping.value = false
  }
}
const editing = ref<string>()

const { region } = useRegion(order.session, order.catalog)
const loading = computed(() => region.value.state === 'loading')
const failed = computed(() => region.value.state === 'error')

const note = computed({
  get: () => order.draft.value?.note ?? '',
  set: (value: string) => order.draftKey.value && order.drafts.setNote(order.draftKey.value, value),
})

/**
 * Orders the office already has for the chosen day. Another one would be a delivery
 * of its own, so the screen says so and the button reads "Send another": two
 * cooks, or one who forgot, should not double a delivery without seeing it.
 */
const history = useHistoryQuery(order.locationId)
/** The order being changed is not another order. */
const others = computed(() => (history.data.value ?? []).filter((past) => past.reference !== order.change.value?.reference))
const sameDay = computed(() => ordersDueOn(others.value, order.deliveryDate.value))
const latestSameDay = computed(() => sameDay.value[0])
const daysWithOrders = computed(
  () => new Set(others.value.filter(isOpen).map((past) => past.deliveryDate)),
)

// While a send is unresolved the frame says so beside the button; the button follows it.
const actionLabel = computed(() => {
  if (sendState.state.value === 'sending') return order.change.value ? t('order.change.saving') : t('order.sending')
  if (sendState.state.value === 'checking') return t('order.checking')
  if (sendState.state.value === 'checkFailed') return t('order.checkAgain')
  if (asksToCancel.value) return t('order.cancel.ask')
  if (order.change.value) return t('order.change.save')
  return sameDay.value.length > 0 ? t('order.sendAnother') : t('order.send')
})

const cannotSend = computed(() => {
  if (!online.value || order.changeClosed.value) return true
  if (order.isEmpty.value) return !asksToCancel.value
  if (sendState.locked.value) return false
  return order.deliveryTimeLost.value || (order.change.value !== undefined && !order.changeMade.value)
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
 * can order for several locations confirm the location of a new order first. A locked order is never sent again.
 */
function send() {
  if (sendState.state.value === 'checkFailed') return void sendState.check()
  if (sendState.locked.value) return
  if (asksToCancel.value) return cancel.open()
  if (order.locations.value.length > 1 && !order.change.value) confirmDialog.value?.open()
  else sendNow()
}

function sendNow() {
  const locationId = order.locationId.value
  const key = order.draftKey.value
  const draft = order.draft.value
  const deliveryDate = order.deliveryDate.value
  if (!locationId || !key || !draft || !deliveryDate || order.isEmpty.value || order.deliveryTimeLost.value || held.value) return
  if (draft.change && !order.changeMade.value) return
  // Locked from here until the office is known to have it, or known not to.
  sendState.begin(key)
  submit.mutate(
    {
      ...(draft.change ? { reference: draft.change.reference, revision: draft.change.revision } : {}),
      submitKey: draft.submitKey,
      locationId,
      deliveryDate,
      deliveryTime: draft.deliveryTime,
      note: draft.note.trim(),
      lines: order.lines.value.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      requests: order.orderedRequests.value.map((request) => ({ ...request })),
      ...(draft.favorite && !draft.change ? { favoriteId: draft.favorite } : {}),
    },
    {
      onSuccess: (sent) => {
        order.drafts.clear(key)
        router.replace({ name: 'order-sent', params: { reference: sent.reference } })
      },
      // A plain no from the server: said as it is, never as an order lost on the way.
      onError: (error) => isNotAllowed(error) && sendState.refused(key),
    },
  )
}

function closeRequest(requestId: string) {
  editing.value = undefined
  order.finishRequest(requestId)
}

/**
 * The order's products, plus those at zero that still have something to show: one being
 * typed, so its row does not vanish under the finger, and those the office removed.
 */
const shownLines = computed(() => {
  const removed = order.changing.value?.lines.filter((line) => line.change && line.quantity === 0).map((line) => line.productId) ?? []
  const extra = [...new Set([...removed, ...(editing.value ? [editing.value] : [])])].flatMap((id) => {
    const product = order.productsById.value.get(id)
    return product && order.quantityOf(id) === 0 ? [{ product, quantity: 0 }] : []
  })
  if (extra.length === 0) return order.lines.value
  const catalogOrder = order.products.value.map((item) => item.id)
  return [...order.lines.value, ...extra].sort(
    (a, b) => catalogOrder.indexOf(a.product.id) - catalogOrder.indexOf(b.product.id),
  )
})

/** The office may offer no times; then there is nothing to ask, unless a time chosen before must be replaced. */
const asksForTime = computed(
  () => order.deliveryPeriodChoices.value.length > 0 || order.exactTimeChoices.value.length > 0 || order.deliveryTimeLost.value,
)

/** "Wed Nov 25 · Any time"; only the day where the office offers no times. */
const deliverySummary = computed(() => {
  const day = order.deliveryDate.value ? format.day(order.deliveryDate.value) : ''
  if (!asksForTime.value) return day
  const time = order.deliveryTime.value ? shortText(order.deliveryTime.value) : t('deliveryTime.any')
  return `${day}${t('order.summary.separator')}${time}`
})

function chooseTime(time: DeliveryTimeChoice | null) {
  if (order.draftKey.value) order.drafts.setDeliveryTime(order.draftKey.value, time)
}

function chooseDay(day: string) {
  if (order.draftKey.value) order.drafts.setDeliveryDate(order.draftKey.value, day)
}

/** The desk's checkout summary (owner, 2026-12-12): the day in words, the time, and its own button labels. */
const longDay = computed(() => {
  const day = order.deliveryDate.value ? format.spokenDay(order.deliveryDate.value) : ''
  return day.charAt(0).toUpperCase() + day.slice(1)
})
const timeText = computed(() => (asksForTime.value ? (order.deliveryTime.value ? fullText(order.deliveryTime.value) : t('deliveryTime.any')) : undefined))
const deskLabel = computed(() => (actionLabel.value === t('order.sendAnother') ? t('order.sendSeparate') : actionLabel.value))
const sameDayShown = computed(() =>
  latestSameDay.value && order.deliveryDate.value
    ? { reference: latestSameDay.value.reference, count: sameDay.value.length, day: format.day(order.deliveryDate.value), canAdd: order.canAddTo(latestSameDay.value), changing: order.change.value !== undefined }
    : undefined,
)
const offerAdd = computed(() => !!sameDayShown.value?.canAdd && !sameDayShown.value.changing && !sendState.locked.value && !held.value)

function addToLatest() {
  if (latestSameDay.value && order.addTo(latestSameDay.value)) window.scrollTo({ top: 0 })
}
</script>

<template>
  <!-- A new order with nothing in it has nothing to send: the page offers the way back instead. A change emptied keeps its action, which asks to cancel. -->
  <OrderLayout
    ref="layout"
    class="group/note"
    one-order
    :title="order.change.value ? t('order.change.title', { reference: order.change.value.reference }) : t('order.reviewTitle')"
    :back="{ name: backTo }"
    :action-label="actionLabel"
    :action-disabled="cannotSend"
    :action-busy="busy"
    :action-hint="hint"
    :action-detail="order.location.value?.name"
    :checkout="desk"
    @action="send"
  >
    <template v-if="desk && order.may.value.place" #aside>
      <CheckoutPanel
        :location="order.location.value?.name"
        :day="longDay"
        :time="timeText"
        :products="order.summary.value.productCount"
        :total="order.summary.value.total"
        :unpriced="order.summary.value.unpricedCount"
        :ready="order.ready.value"
        :label="deskLabel"
        :disabled="cannotSend"
        :busy="busy"
        :hint="hint"
        :same-day="sameDayShown"
        :offer-add="offerAdd"
        :favorite="layout?.favoriteState"
        :clearable="order.clearable.value"
        :went-out="layout?.favoriteFrom && layout.wentOut ? { tone: layout.wentOut.tone, text: layout.wentOut.banner } : undefined"
        @send="send"
        @add="addToLatest"
        @favorite="layout?.askToSaveFavorite()"
        @clear="layout?.askToClear()"
      />
    </template>
    <RegionNotice class="mx-3 mt-2 max-sm:mx-1.5 sm:mx-0" :region="region" @retry="retry" />
    <ListStatus v-if="loading || failed" :failed="failed" @retry="retry" />
    <div v-else-if="order.isEmpty.value && editing === undefined" class="px-4 py-12 text-center desk:px-0">
      <p class="mx-auto max-w-md text-lg font-semibold text-balance">{{ asksToCancel ? t('order.cancel.allZero') : order.change.value ? t('order.change.empty') : t('order.reviewEmpty') }}</p>
      <RouterLink
        :to="{ name: 'order-usual' }"
        class="raised pressable mt-4 inline-flex h-12 items-center rounded-lg bg-brand px-6 font-normal hc:font-semibold text-on-brand active:bg-brand-press"
      >
        {{ t('order.backToUsual') }}
      </RouterLink>
    </div>
    <template v-else>
      <!-- On a phone at the top; on a desk it stays with the order panel beside (owner, 2026-12-12). -->
      <WentOutBanner v-if="layout?.favoriteFrom && layout.wentOut" class="mx-3 mt-3 mb-1 desk:hidden" :tone="layout.wentOut.tone" :text="layout.wentOut.banner" />
      <FavoriteFrom
        v-if="layout?.favoriteFrom"
        :name="layout.favoriteFrom.name"
        :sends-at="layout.sendsToday ? sayTime(layout.sendsToday, locale) : undefined"
        :stopping="stopping"
        :failed="stopFailed"
        @stop="stopToday"
      />
      <section class="border-b border-line px-4 py-3 desk:px-0 desk:pt-0 desk:pb-4" aria-labelledby="delivery-heading">
        <!-- On a phone seen in the bar and on the button, said here for a screen reader; a desk shows Delivery as the section's heading. -->
        <h2 id="delivery-heading" class="sr-only desk:not-sr-only desk:mb-4 desk:flex desk:items-center desk:gap-2.5 desk:text-lg desk:font-semibold">
          <AppIcon name="truck" :size="21" class="hidden shrink-0 text-brand-text desk:block" />
          <span class="desk:hidden">{{ t('order.deliveryTo') }} {{ order.location.value?.name }}</span>
          <span class="hidden desk:inline">{{ t('order.delivery.heading') }}</span>
        </h2>
        <DeliveryFold :summary="deliverySummary" :needed="order.deliveryTimeLost.value" :desk="desk">
          <p class="quiet-label desk:text-sm desk:font-medium desk:text-ink">{{ t('order.deliveryDay') }}</p>
          <DeliveryDayPicker
            v-if="order.session.data.value && order.deliveryDate.value"
            class="mt-2"
            :choices="order.deliveryChoices.value"
            :chosen="order.deliveryDate.value"
            :today="order.session.data.value.today"
            :delivery-weekdays="order.session.data.value.deliveryWeekdays"
            :days-with-orders="daysWithOrders"
            :locked="held"
            @choose="chooseDay"
          />
          <template v-if="asksForTime">
            <DeliveryTimePicker
              class="mt-4"
              :chosen="order.deliveryTimeLost.value ? undefined : (order.draft.value?.deliveryTime ?? null)"
              :periods="order.deliveryPeriodChoices.value"
              :exact-times="order.exactTimeChoices.value"
              :locked="held"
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
        </DeliveryFold>
        <!-- On a desk it sits in the summary, above what can be done about it. -->
        <SameDayNotice
          v-if="latestSameDay && order.deliveryDate.value"
          class="mt-3 desk:hidden"
          :reference="latestSameDay.reference"
          :count="sameDay.length"
          :day="format.day(order.deliveryDate.value)"
          :changing="order.change.value !== undefined"
          :can-add="order.canAddTo(latestSameDay)"
          @add="addToLatest"
        />
      </section>

      <!-- A desk names the products with their count, adding one beside (owner, 2026-12-12). -->
      <div v-if="!held" class="hidden items-center justify-between gap-4 pt-7 pb-2 desk:flex">
        <h2 class="text-lg font-semibold">{{ t('order.checkout.products', { n: order.summary.value.productCount }) }}</h2>
        <RouterLink :to="{ name: backTo }" class="pressable flex min-h-10 items-center gap-2 rounded-lg border border-brand-text/50 px-4 text-sm font-medium text-brand-text hover:bg-brand-tint focus-visible:ring-3 focus-visible:ring-brand-text/25 focus-visible:outline-none">
          <AppIcon name="plus" :size="17" />{{ t('order.addProduct') }}
        </RouterLink>
      </div>
      <ColumnHeader v-if="shownLines.length > 0" checkout />
      <ul v-if="shownLines.length > 0" class="ui-card overflow-hidden rounded-lg mx-3 mt-4 max-sm:mx-1.5 max-sm:mt-1 sm:mx-0">
        <ProductRow
          v-for="line in shownLines"
          :key="line.product.id"
          :product="line.product"
          :quantity="line.quantity"
          :usual-quantity="order.usualQuantities.value.get(line.product.id)"
          :locked="held"
          :editing="editing === line.product.id"
          :show-photo="order.showPhotos.value"
          :held-note="heldNote(line.product.id)"
          :removable="line.quantity > 0 && !held && !heldNote(line.product.id)"
          checkout
          @remove="layout?.removeLine(line.product.id)"
          @change="order.setQuantity(line.product.id, $event)"
          @edit="editing = line.product.id"
          @close="editing = undefined"
        />
      </ul>

      <section v-if="order.requests.value.length > 0" class="mt-2">
        <h2 class="quiet-label px-4 pt-2.5 pb-1 font-semibold hc:bg-brand-tint hc:py-1.5 hc:text-ink desk:px-3">
          {{ t('order.request.heading') }}
        </h2>
        <ul>
          <RequestRow
            v-for="request in order.requests.value"
            :key="request.id"
            :request="request"
            :locked="held"
            :editing="editing === request.id"
            :held-note="heldNote(request.id)"
            :removable="!held && !heldNote(request.id)"
            @remove="layout?.removeLine(request.id)"
            @change="order.setRequestQuantity(request.id, $event, editing === request.id)"
            @edit="editing = request.id"
            @close="closeRequest(request.id)"
          />
        </ul>
      </section>

      <p
        v-if="order.summary.value.unpricedCount > 0"
        class="mx-4 mt-4 flex items-start gap-2 rounded-lg bg-waiting-tint px-3 py-2 text-sm text-waiting desk:hidden"
      >
        <AppIcon name="alert" :size="20" />
        <span>{{ t('order.summary.unpricedNote', order.summary.value.unpricedCount) }}</span>
      </p>

      <label class="mt-4 block px-4 desk:px-0">
        <span class="quiet-label desk:text-sm desk:font-medium desk:text-ink">{{ t('order.noteLabel') }}</span>
        <textarea
          v-model="note"
          rows="3"
          maxlength="500"
          class="mt-2 block w-full ui-field px-3 py-2 text-base focus:outline-none focus-visible:ring-3 focus-visible:ring-brand-text disabled:opacity-60"
          :disabled="held"
          :placeholder="t('order.notePlaceholder')"
        />
      </label>

      <!-- Back to the list of products; the order in hand waits there, with its own way back here. -->
      <div v-if="!held" class="px-4 pt-4 desk:hidden">
        <RouterLink
          :to="{ name: backTo }"
          class="raised pressable flex min-h-12 items-center justify-center gap-2 rounded-lg border border-key-edge bg-key px-4 font-normal hc:font-semibold active:bg-tap"
        >
          <AppIcon name="plus" :size="20" />
          <span>{{ t('order.addProduct') }}</span>
        </RouterLink>
      </div>

      <!-- On a desk, beside the list instead, under Send. -->
      <div v-if="order.clearable.value" class="px-4 pt-2 desk:hidden">
        <FavoriteButton v-if="layout?.favoriteState" class="w-full" :state="layout.favoriteState" @save="layout?.askToSaveFavorite()" />
        <button type="button" class="pressable min-h-12 w-full rounded-lg px-4 font-semibold text-problem active:bg-problem-tint" @click="layout?.askToClear()">
          {{ t('order.clear.action') }}
        </button>
      </div>

      <p v-if="order.change.value && order.changing.value?.cancelRequest?.keptAt" class="px-4 pt-4 text-sm text-muted desk:px-0">{{ t('order.cancel.kept') }}</p>
      <div v-else-if="order.change.value && !held && cancel.canAsk(order.changing.value)" class="px-4 pt-4 desk:px-0">
        <button
          type="button"
          class="pressable flex min-h-12 w-full items-center justify-center rounded-lg px-4 font-semibold text-problem active:bg-problem-tint disabled:opacity-60"
          :disabled="!online"
          @click="cancel.open"
        >
          {{ t('order.cancel.ask') }}
        </button>
      </div>

      <ConfirmLocationDialog
        v-if="order.location.value && order.deliveryDate.value"
        ref="confirmDialog"
        :location="order.location.value"
        :delivery-day="format.day(order.deliveryDate.value)"
        :delivery-time="order.deliveryTime.value ? fullText(order.deliveryTime.value) : undefined"
        :product-count="order.summary.value.productCount + order.orderedRequests.value.length"
        :total="order.summary.value.total"
        :unpriced="order.summary.value.unpricedCount"
        @confirm="sendNow"
      />
    </template>
    <CancelRequestDialog
      v-if="order.changing.value"
      ref="cancelDialog"
      :reference="order.changing.value.reference"
      :unsaved="order.changeMade.value"
      :busy="cancel.busy.value"
      :failed="cancel.failed.value"
      :refused="cancel.refused.value"
      @ask="order.changing.value && cancel.ask(order.changing.value)"
    />
  </OrderLayout>
</template>
