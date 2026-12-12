<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, useRouter } from 'vue-router'

import { provideBusinessName } from '@/shared/businessName'
import AppIcon from '@/shared/AppIcon.vue'
import { useConnection } from '@/shared/connection'
import { usePageTitle } from '@/shared/pageTitle'
import ClearOrderDialog from '../components/ClearOrderDialog.vue'
import FavoriteSheets from './FavoriteSheets.vue'
import { useSaveFavorite } from './useSaveFavorite'
import { useTopBarCart } from './useTopBarCart'
import ChangeStrip from '../components/ChangeStrip.vue'
import OrderBar from '../components/OrderBar.vue'
import OrderSummaryPanel from '../components/OrderSummaryPanel.vue'
import RemovedNotice from '../components/RemovedNotice.vue'
import { useHeldNote } from './changeOrder'
import { useRemoveLine } from './useRemoveLine'
import SendNotice from '../components/SendNotice.vue'
import type { OrderInHand } from '../../model'
import { useResolveSends, useSendState } from './sendState'
import OrderTopBar from './OrderTopBar.vue'
import CustomerViewPill from '@/shared/CustomerViewPill.vue'
import { customerView } from '@/shared/customerView'
import { useKeepChangeCurrent, useOrder } from './useOrder'
import { frameColumns } from './layoutFrame'
import { markShown } from './pageLanding'
import ReminderButton from './ReminderButton.vue'
import { useMeasuredHeight } from './useMeasuredHeight'

/**
 * The frame of every ordering screen: the brand bar, the connection notice, the list, and the order's next step (a bar
 * on a phone, a panel on a desktop), and a cart in the top bar while the order being prepared has anything in it.
 * It says when a sent order is being changed, and settles a send whose result is unknown, on whichever screen the person
 * is: it says so beside the next step, holds the order still, and asks the office whether it arrived.
 */
const props = withDefaults(
  defineProps<{
    title: string
    /** Hide the title from sight (screen readers still get it) when the switch shows where you are. */
    titleHidden?: boolean
    back?: RouteLocationRaw
    /** Names where back goes, such as "Your usual", for screens reached from more than one list. */
    backLabel?: string
    /** The screen shows one order, which is its location's: the location is named and cannot be switched. */
    oneOrder?: boolean
    /** The next step. No bar or panel when absent, as on the confirmation and Your orders. */
    actionLabel?: string
    actionDisabled?: boolean
    actionBusy?: boolean
    actionHint?: string
    /** A second line on the action button, such as the location an order goes to. */
    actionDetail?: string
    /** Review on a desk: the screen's own checkout summary (its aside) takes the order panel's place. */ checkout?: boolean
  }>(),
  { back: undefined, backLabel: undefined, actionLabel: undefined, actionHint: undefined, actionDetail: undefined },
)
const emit = defineEmits<{ action: [] }>()

const { t } = useI18n()
const router = useRouter()
onMounted(markShown)
const online = useConnection()
const order = useOrder()
/** The strips between the top bar and the screen (a change, a notice, offline): the open order's panel leaves them room, so its total stays in view. */
const stripsHeight = useMeasuredHeight('strips')
provideBusinessName(() => order.session.data.value?.brand?.name)
usePageTitle(() => props.title)

const send = useSendState(order)
useResolveSends(send)
useKeepChangeCurrent(order)
/** Out of the change, to the order as the office has it. */
function leaveChange() {
  const reference = order.change.value?.reference
  order.leaveChange()
  router.push({ name: 'order-history', query: { order: reference } })
}

const clearDialog = useTemplateRef('clearDialog')
const askToClear = () => clearDialog.value?.open()
const remover = useRemoveLine(order)
const heldNote = useHeldNote(order)

const favorite = useSaveFavorite(order)
defineExpose({ askToClear, askToSaveFavorite: favorite.ask, removeLine: remover.remove, favoriteState: favorite.state, favoriteFrom: favorite.from, wentOut: favorite.wentOut, sendsToday: favorite.sendsToday, stopToday: favorite.stopToday })

const inHand = computed<OrderInHand>(() => ({
  ready: order.ready.value,
  empty: order.isEmpty.value,
  clearable: order.clearable.value,
  lines: order.lines.value,
  requests: order.orderedRequests.value,
  summary: order.summary.value,
  changing: order.change.value?.reference,
  removable: send.held.value ? [] : [...order.lines.value.map(({ product }) => product.id), ...order.orderedRequests.value.map(({ id }) => id)].filter((id) => !heldNote(id)),
  ...(remover.notice.value ? { removed: remover.notice.value } : {}),
  ...(favorite.state.value ? { favorite: favorite.state.value } : {}),
  ...(favorite.from.value ? { fromFavorite: favorite.from.value.name, ...(favorite.schedule.value ? { fromSchedule: favorite.schedule.value } : {}) } : {}),
  favoritesOn: !!order.session.data.value?.features.favorites, showPhotos: order.showPhotos.value,
  ...(favorite.wentOut.value ? { wentOut: { tone: favorite.wentOut.value.tone, text: favorite.wentOut.value.banner } } : {}),
}))

const cart = useTopBarCart(order)

const changeState = computed(() => {
  if (!order.change.value) return undefined
  if (order.changeClosed.value) return order.changeMade.value ? ('closedUnsaved' as const) : ('closed' as const)
  return order.change.value.updated ? ('updated' as const) : ('open' as const)
})

// Beside the button that was pressed, so the outcome is in sight wherever the list is scrolled.
const sendNotice = computed(() => ({
  state: send.state.value,
  notSent: send.notSent.value,
  notAllowed: send.notAllowed.value,
  change: changeState.value,
  canceled: order.changeCanceled.value,
  // Review's own button becomes "Check again".
  offerCheck: props.actionLabel !== t('order.checkAgain'),
}))
</script>

<template>
  <!-- A number pad opened in the list stops short of the bar, which is taller while the notice is open. -->
  <div class="ui-page flex min-h-dvh flex-col text-ink" :style="{ '--strips-height': `${stripsHeight}px`, ...(send.notSent.value ? { '--order-bar-room': '14rem' } : {}) }">
    <OrderTopBar :title="title" :title-hidden="titleHidden" :back="back" :back-label="backLabel" :one-order="oneOrder" :cart="cart" />
    <CustomerViewPill />

    <!-- The strips, measured so the open order's panel leaves them room. -->
    <div ref="strips">
    <ChangeStrip
      v-if="order.change.value"
      :reference="order.change.value.reference"
      :made="order.changeMade.value"
      :updated="order.change.value.updated"
      :closed="order.changeClosed.value"
      :canceled="order.changeCanceled.value"
      :locked="send.locked.value"
      @leave="leaveChange"
    />
    <!-- Without a button to sit beside, under the strip, which already says it when the office has confirmed the order. -->
    <SendNotice v-if="!actionLabel && !order.changeClosed.value" v-bind="sendNotice" @check="send.check" @dismiss="send.dismissNotSent" />
    <!-- Where the person may only view: their role there; nothing below can be added or sent. -->
    <!-- Not while the office sees as a customer: its pill already says view only. -->
    <p v-if="!order.may.value.place && !customerView()" class="bg-well px-4 py-2.5 text-sm font-semibold desk:px-8" role="status"><span class="mx-auto flex max-w-[112.5rem] items-center gap-2"><AppIcon name="lock" :size="18" />{{ t('order.viewOnly') }}</span></p>
    <p v-else-if="!online && !send.locked.value" class="flex items-center gap-2 bg-waiting-tint px-4 py-2.5 text-sm font-semibold text-waiting" role="status">
      <AppIcon name="offline" :size="20" /><span>{{ t('order.offline') }}</span>
    </p>
    <p v-else-if="!order.drafts.saved" class="flex items-center gap-2 bg-problem-tint px-4 py-2.5 text-sm font-semibold text-problem" role="alert">
      <AppIcon name="alert" :size="20" /><span>{{ t('order.notSaved') }}</span>
    </p>
    </div>
    <div
      class="group/frame mx-auto w-full max-w-[112.5rem] flex-1 pt-4 pb-(--shadow-room) max-sm:pt-0 desk:px-8"
      :class="frameColumns(!!((actionLabel && order.may.value.place) || $slots.aside), !!$slots.rail)"
    >
      <!-- On a wide screen, a list's categories down the side, in place of its chips; the reminder right under it, held in sight once the list is longer than the screen (owner, 2026-12-12). -->
      <div v-if="$slots.rail" class="hidden wide:block">
        <div class="sticky top-[calc(var(--top-bar-height,0px)+1rem)] flex max-h-[calc(100dvh-var(--top-bar-height,0px)-var(--prototype-strip,0px)-2rem)] flex-col">
          <div class="-mx-1 flex min-h-0 flex-initial flex-col overflow-y-auto overscroll-contain px-1 pb-1"><slot name="rail" /></div>
          <div class="mt-4 shrink-0 border-t border-line pt-4 empty:hidden"><ReminderButton place="rail" /></div>
        </div>
      </div>
      <main class="@container/olist min-w-0">
        <slot />
      </main>
      <aside v-if="(actionLabel && order.may.value.place) || $slots.aside" class="hidden desk:block">
        <!-- A screen's own panel (a past order, Review's checkout); the column fits the window, the order's panel's products taking the room left (owner, 2026-12-12). -->
        <div
          class="sticky top-[calc(var(--top-bar-height,0px)+1rem)] flex max-h-[calc(100dvh-var(--top-bar-height,0px)-var(--prototype-strip,0px)-var(--strips-height,0px)-2.25rem)] flex-col gap-4"
          :class="$slots.aside ? 'overflow-y-auto overscroll-contain' : ''"
        >
          <template v-if="checkout"><SendNotice v-bind="sendNotice" class="rounded-lg" @check="send.check" @dismiss="send.dismissNotSent" /><RemovedNotice v-if="inHand.removed" class="rounded-lg" :text="inHand.removed" @undo="remover.undo" /></template>
          <slot name="aside" />
          <OrderSummaryPanel
            v-if="actionLabel && order.may.value.place && !checkout"
            :class="$slots.aside ? 'shrink-0' : 'min-h-0'"
            :order="inHand"
            :location="order.location.value?.name"
            :action-label="actionLabel"
            :disabled="actionDisabled"
            :busy="actionBusy"
            :hint="actionHint"
            :detail="actionDetail"
            @action="emit('action')"
            @clear="askToClear"
            @favorite="favorite.ask"
            @remove="remover.remove"
            @quantity="order.setQuantity"
            @request-quantity="(id, quantity) => order.setRequestQuantity(id, quantity, false)"
          >
            <template #notice>
              <SendNotice v-bind="sendNotice" class="rounded-t-lg" @check="send.check" @dismiss="send.dismissNotSent" />
              <RemovedNotice v-if="inHand.removed" :text="inHand.removed" @undo="remover.undo" />
            </template>
            <template #extra><ReminderButton wide-hidden /></template>
          </OrderSummaryPanel>
        </div>
      </aside>
    </div>

    <OrderBar
      v-if="actionLabel && order.may.value.place"
      :order="inHand"
      :action-label="actionLabel"
      :disabled="actionDisabled"
      :busy="actionBusy"
      :hint="actionHint"
      :detail="actionDetail"
      @action="emit('action')"
      @clear="askToClear"
      @favorite="favorite.ask"
      @remove="remover.remove"
      @undo="remover.undo"
    >
      <template #notice>
        <SendNotice v-bind="sendNotice" @check="send.check" @dismiss="send.dismissNotSent" />
        <RemovedNotice v-if="inHand.removed" :text="inHand.removed" @undo="remover.undo" />
      </template>
      <template #extra><ReminderButton /></template>
    </OrderBar>
    <FavoriteSheets :favorites="favorite" />
    <ClearOrderDialog ref="clearDialog" :item-count="order.summary.value.productCount + order.orderedRequests.value.length" @clear="order.clear" />
  </div>
</template>
