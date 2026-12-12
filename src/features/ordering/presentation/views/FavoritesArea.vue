<script setup lang="ts">
import { favoriteTimes } from '@core/favorites'
import type { IsoDate, Weekday } from '@core/ordering'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import FavoriteSheet from '../components/FavoriteSheet.vue'
import FavoriteOffer from '../components/FavoriteOffer.vue'
import FavoriteTickets from '../components/FavoriteTickets.vue'
import type { SavedKind } from '../components/FavoritesRail.vue'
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
import { useWentOut } from './useWentOut'
import { useDesk } from '@/shared/useDesk'

/**
 * Favorites on both tabs: at most one prompt above the list (useFavoritePrompts), on Favorites the
 * tickets (ready ones first), a favorite's sheet, and the reminder's settings when the offer above asks. A favorite
 * used goes into the cart, asking first if the cart has products, then to the review to check and send.
 */
/** `row`: the favorites themselves, as cards, with only a held send's question above (on Products: the prompts, no cards); `query` narrows them; `chosen` is the one picked beside. */
const { row = true, query = '', kind, chosen } = defineProps<{ row?: boolean; query?: string; kind?: SavedKind; chosen?: string }>()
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

const say = (days: readonly Weekday[], at: string) => ({ days: sayDays(days, locale.value), time: sayTime(at, locale.value) })
const readyIds = computed(() => new Set(favorites.ready.value.map((favorite) => favorite.id)))
/** What the business lets this client's people use: a feature it turned off does not show. */
const features = order.features
const sayDay = (day: IsoDate, today: IsoDate) => {
  const ahead = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  if (ahead === 0) return t('favorites.card.today')
  if (ahead === 1) return t('favorites.card.tomorrow')
  if (ahead === -1) return t('favorites.card.yesterday')
  return new Intl.DateTimeFormat(locale.value, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
}
const tickets = useFavoriteTickets(order, favorites, readyIds, say, sayDay, () => query)
/** Narrowed to the kind chosen beside, as the menu is: it sends on its own, it is scheduled, or it is only kept. */
const shownItems = computed(() =>
  features.value.favorites ? tickets.items.value.filter((ticket) => !kind || (ticket.auto ? 'auto' : ticket.schedule ? 'scheduled' : 'favorites') === kind) : [],
)
/** Shown to whoever may look, as the side menu is; someone who may not order sees them locked (owner, 2026-12-12). */
const showRow = computed(() => shownItems.value.length > 0)
const { sendPrompt, answering, answerFailed, answer } = useSendPrompt(order, favorites)
const { firstReady, suggestion, closeSuggestion } = useFavoritePrompts(order, favorites, sendPrompt)

const opened = computed(() => favorites.shown(openId.value, readyIds.value))
/** When the favorite whose ••• is open last went out, said in its sheet. */
const sayWentOut = useWentOut()
const openedWent = computed(() => {
  const kept = favorites.favorites.value.find((favorite) => favorite.id === openId.value)
  return kept ? sayWentOut(kept, favorites.sends.value, favorites.timeZone.value) : undefined
})
/** For the desk's heading: when it last went out, said as its card says it, or that it never has. */
const openedLast = computed(() => {
  if (openedWent.value) return openedWent.value.short
  const last = tickets.items.value.find((ticket) => ticket.id === openId.value)?.last
  return last ? t('favorites.dialog.lastDay', { day: last }) : t('favorites.dialog.never')
})

function open(id: string, edit = false) {
  openId.value = id
  editing.value = edit
  failed.value = false
  favoriteSheet.value?.open()
}
const desk = useDesk()
/**
 * From its ticket. On a desk, where the order is beside the list, its products become the order's and
 * the person stays (owner, 2026-12-11); on a phone, into the cart, then to the review.
 */
function review(id: string) {
  openId.value = id
  if (!desk.value) return use()
  fill(id)
  emit('choose', id)
}
/**
 * On a desk, the order beside becomes the favorite's at once, with no Undo: moving from favorite to
 * favorite is just choosing (owner, 2026-12-12). An order put together on Products is asked about first,
 * as everywhere a favorite replaces one, and then goes to the review.
 */
function fill(id: string) {
  const favorite = favorites.favorites.value.find((kept) => kept.id === id)
  const key = order.draftKey.value
  if (!favorite || !order.may.value.place || sendState.locked.value || order.change.value || !key) return
  openId.value = id
  if (!order.isEmpty.value && !order.draft.value?.favorite) return use()
  order.drafts.replaceQuantities(key, favorites.quantitiesOf(favorite), favorite.id)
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
/**
 * Asks before replacing an order put together on Products; an order a favorite filled is replaced at once, on a phone as on a
 * desk (owner, 2026-12-12): moving from favorite to favorite is just choosing. Nor asks when it already holds just these products.
 */
function use() {
  const favorite = favorites.favorites.value.find((kept) => kept.id === openId.value)
  if (!order.may.value.place || sendState.locked.value || order.change.value || !favorite) return
  const same = JSON.stringify(Object.entries(favorites.quantitiesOf(favorite)).sort()) === JSON.stringify(Object.entries(order.draft.value?.quantities ?? {}).filter(([, quantity]) => quantity > 0).sort())
  if (order.isEmpty.value || same || order.draft.value?.favorite) apply()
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
const save = ({ autoSend, ...values }: { name: string; days: Weekday[]; at: string; autoSend?: boolean }) =>
  openId.value &&
  run(async () => {
    const id = openId.value as string
    await favorites.write.mutateAsync({ kind: 'set', change: { id, locationId: locationId(), ...values } })
    // Its days saved first: sending on its own needs them.
    if (autoSend !== undefined) await favorites.write.mutateAsync({ kind: 'autoSend', id, on: autoSend, locationId: locationId() })
  })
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
    :view-only="!order.may.value.place"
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
    :went-out="openedWent?.short"
    :last-sent="openedLast"
    :schedules="features.schedules"
    :times="favoriteTimes(order.session.data.value?.cutoff)"
    :cutoff="order.session.data.value?.cutoff ?? null"
    :editing="editing"
    @skip="skip"
    @remove="remove"
    @save="save"
    @auto-send="setAutoSend"
  />
  <ReplaceOrderDialog ref="replace" :product-count="order.summary.value.productCount" @replace="apply" />
</template>
