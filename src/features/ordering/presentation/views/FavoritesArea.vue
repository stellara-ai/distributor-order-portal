/**
 * From its ticket. On a desk, where the order is beside the list, its products become the order's at
 * once, with Undo there, and the person stays (owner, 2026-12-11); on a phone, into the cart, then to the review.
 */
function review(id: string) {
  openId.value = id
  if (!desk.value || !undo) return use()
  fill(id)
  emit('choose', id)
}
/** On a desk, the order beside becomes the favorite's, with Undo there. */
function fill(id: string) {
  const favorite = favorites.favorites.value.find((kept) => kept.id === id)
  if (!undo || !favorite || sendState.locked.value || order.change.value || !order.draftKey.value) return
  undo.replace(favorites.quantitiesOf(favorite), favorite.id, favorite.name)
}
/** Picked in the menu beside (a tap or up and down), on a desk it fills the order too (owner, 2026-12-12). */
watch(
  () => chosen,
  (id) => {
    if (id && desk.value && order.draft.value?.favorite !== id) fill(id)
  },
)<script setup lang="ts">
import { favoriteTimes } from '@core/favorites'
import type { IsoDate, Weekday } from '@core/ordering'
import { computed, inject, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import FavoriteSheet from '../components/FavoriteSheet.vue'
import FavoriteOffer from '../components/FavoriteOffer.vue'
import FavoriteTickets from '../components/FavoriteTickets.vue'
import ReadyBanner from '../components/ReadyBanner.vue'
import ReplaceOrderDialog from '../components/ReplaceOrderDialog.vue'
import SendBanner from '../components/SendBanner.vue'
import { sayDays, sayTime } from '../components/scheduleWords'
import { useSendState } from './sendState'
import { useFavoritePrompts } from './useFavoritePrompts'
import { useFavoriteTickets } from './useFavoriteTickets'
import { useFavorites } from './useFavorites'
import { useNoticeLink, useSendPrompt } from './useSendPrompt'
import { useOrder } from './useOrder'
import { orderUndoKey } from './useRemoveLine'
import { useDesk } from '@/shared/useDesk'

/**
 * Favorites on both tabs: at most one prompt above the list (useFavoritePrompts), on Favorites the
 * tickets (ready ones first), a favorite's sheet, and the reminder's settings when the offer above asks. A favorite
 * used goes into the cart, asking first if the cart has products, then to the review to check and send.
 */
/** `row`: the favorites themselves, as cards, with only a held send's question above (on Products: the prompts, no cards); `query` narrows them; `chosen` is the one picked beside. */
const { row = true, query = '', chosen } = defineProps<{ row?: boolean; query?: string; chosen?: string }>()
/** A card used on a desk is picked, as the menu beside would pick it. */
const emit = defineEmits<{ choose: [id: string] }>()

const { t, locale } = useI18n()
const router = useRouter()
const order = useOrder()
const sendState = useSendState(order)
const favorites = useFavorites(order)

const favoriteSheet = useTemplateRef('favoriteSheet')
const replace = useTemplateRef('replace')
const openId = ref<string>()
/** Opened from its ticket's ⋯, for its name and days only. */
const editing = ref(false)
const failed = ref(false)

const say = (days: readonly Weekday[], at: string) => `${sayDays(days, locale.value)} · ${sayTime(at, locale.value)}`
const readyIds = computed(() => new Set(favorites.ready.value.map((favorite) => favorite.id)))
/** What the business lets this client's people use: a feature it turned off does not show. */
const features = order.features
const sayDay = (day: IsoDate, today: IsoDate) => {
  const ahead = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  if (ahead === 0) return t('favorites.card.today')
  if (ahead === 1) return t('favorites.card.tomorrow')
  if (ahead === -1) return t('favorites.card.yesterday')
  return new Intl.DateTimeFormat(locale.value, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
}
const tickets = useFavoriteTickets(order, favorites, readyIds, say, sayDay, () => query)
const shownItems = computed(() => (features.value.favorites ? tickets.items.value : []))
const showRow = computed(() => order.may.value.place && shownItems.value.length > 0)
const { sendPrompt, answering, answerFailed, answer } = useSendPrompt(order, favorites)
const { firstReady, suggestion, closeSuggestion } = useFavoritePrompts(order, favorites, sendPrompt)

const opened = computed(() => favorites.shown(openId.value, readyIds.value))

function open(id: string, edit = false) {
  openId.value = id
  editing.value = edit
  failed.value = false
  favoriteSheet.value?.open()
}
const desk = useDesk()
const undo = inject(orderUndoKey, undefined)
/**
 * From its ticket. On a desk, where the order is beside the list, its products become the order's at
 * once, with Undo there, and the person stays (owner, 2026-12-11); on a phone, into the cart, then to the review.
 */
function review(id: string) {
  openId.value = id
  if (!desk.value || !undo) return use()
  fill(id)
  emit('choose', id)
}
/** On a desk, the order beside becomes the favorite's, with Undo there. */
function fill(id: string) {
  const favorite = favorites.favorites.value.find((kept) => kept.id === id)
  if (!undo || !favorite || sendState.locked.value || order.change.value || !order.draftKey.value) return
  undo.replace(favorites.quantitiesOf(favorite), favorite.id, favorite.name)
}
/** Picked in the menu beside (a tap, or up and down), on a desk it fills the order too (owner, 2026-12-12). */
watch(
  () => chosen,
  (id) => {
    if (id && desk.value && order.draft.value?.favorite !== id) fill(id)
  },
)

useNoticeLink(favorites, open)

/** Into the cart, then to the review. */
function apply() {
  const favorite = favorites.favorites.value.find((kept) => kept.id === openId.value)
  const key = order.draftKey.value
  if (!favorite || !key || order.change.value) return
  order.drafts.replaceQuantities(key, favorites.quantitiesOf(favorite), favorite.id)
  favoriteSheet.value?.close()
  router.push({ name: 'order-review' })
}
/** Asks before replacing an order in hand, unless it already holds just these products and quantities. */
function use() {
  const favorite = favorites.favorites.value.find((kept) => kept.id === openId.value)
  if (sendState.locked.value || order.change.value || !favorite) return
  const same = JSON.stringify(Object.entries(favorites.quantitiesOf(favorite)).sort()) === JSON.stringify(Object.entries(order.draft.value?.quantities ?? {}).filter(([, quantity]) => quantity > 0).sort())
  if (order.isEmpty.value || same) apply()
  else replace.value?.open()
}

async function run(work: () => Promise<unknown>, after?: () => void) {
  failed.value = false
  try {
    await work()
    after?.()
  } catch {
    failed.value = true
  }
}
const locationId = () => order.locationId.value as string
const save = (values: { name: string; days: Weekday[]; at: string }) =>
  openId.value && run(() => favorites.write.mutateAsync({ kind: 'set', change: { id: openId.value as string, locationId: locationId(), ...values } }))
const sendReady = () => firstReady.value && review(firstReady.value.id)
const skipReady = () => firstReady.value && tickets.skipTicket(firstReady.value.id)
const setAutoSend = (on: boolean) => openId.value && run(() => favorites.write.mutateAsync({ kind: 'autoSend', id: openId.value as string, on, locationId: locationId() }))
const skip = () => openId.value && run(() => favorites.write.mutateAsync({ kind: 'skip', id: openId.value as string, locationId: locationId() }), () => favoriteSheet.value?.close())
/** From its ticket's sheet, it leaves with Undo; from a banner's sheet, after asking, at once. */
function remove() {
  const id = openId.value
  if (!id) return
  if (!editing.value) return run(() => tickets.removeNow(id), () => favoriteSheet.value?.close())
  const name = favorites.favorites.value.find((kept) => kept.id === id)?.name ?? ''
  favoriteSheet.value?.close()
  tickets.later.remove(id, name)
}
</script>

<template>
  <SendBanner
    v-if="sendPrompt"
    :kind="sendPrompt.kind"
    :words="sendPrompt.words"
    :busy="answering"
    :failed="answerFailed"
    :locked="sendState.locked.value"
    @answer="answer"
    @open="sendPrompt.send.favoriteId && open(sendPrompt.send.favoriteId)"
  />
  <ReadyBanner
    v-if="!row && firstReady"
    :name="firstReady.name"
    :more="favorites.ready.value.length - 1"
    :locked="sendState.locked.value"
    @use="sendReady"
    @skip="skipReady"
    @open="open(firstReady.id)"
  />
  <FavoriteOffer
    v-if="!row && suggestion"
    :times="suggestion.times"
    :names="suggestion.names"
    :more="suggestion.more"
    :saving="favorites.write.isPending.value"
    @accept="favorites.keepSuggestion"
    @close="closeSuggestion(suggestion.key)"
  />
  <FavoriteTickets
    v-if="row && showRow"
    :tickets="shownItems"
    :removed="tickets.later.waiting.value"
    :locked="sendState.locked.value || !!order.change.value"
    :chosen="chosen ?? order.draft.value?.favorite"
    :desk="desk"
    @review="review"
    @edit="(id) => open(id)"
    @undo="tickets.later.undo"
  />
  <p v-if="row && query.trim() !== '' && shownItems.length === 0 && favorites.favorites.value.length > 0" class="px-4 py-5 text-muted desk:px-0">{{ t('favorites.noMatch', { query: query.trim() }) }}</p>
  <p v-if="row && tickets.failed.value" class="px-4 text-sm font-semibold text-problem desk:px-0" role="alert">{{ t('favorites.failed') }}</p>
  <FavoriteSheet
    ref="favoriteSheet"
    :favorite="opened"
    :saving="favorites.write.isPending.value"
    :failed="failed"
    :locked="sendState.locked.value || !!order.change.value"
    :schedules="features.schedules"
    :times="favoriteTimes(order.session.data.value?.cutoff)"
    :cutoff="order.session.data.value?.cutoff ?? null"
    :editing="editing"
    @use="use"
    @skip="skip"
    @remove="remove"
    @save="save"
    @auto-send="setAutoSend"
  />
  <ReplaceOrderDialog ref="replace" :product-count="order.summary.value.productCount" @replace="apply" />
</template>
