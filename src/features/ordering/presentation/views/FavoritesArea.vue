<script setup lang="ts">
import { DEFAULT_TIME, favoriteTimes, type Reminder } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import FavoriteSheet from '../components/FavoriteSheet.vue'
import FavoriteOffer from '../components/FavoriteOffer.vue'
import FavoriteTickets from '../components/FavoriteTickets.vue'
import ReadyBanner from '../components/ReadyBanner.vue'
import ReminderOffer from '../components/ReminderOffer.vue'
import ReminderSheet from '../components/ReminderSheet.vue'
import ReplaceOrderDialog from '../components/ReplaceOrderDialog.vue'
import SendBanner from '../components/SendBanner.vue'
import { sayDays, sayTime } from '../components/scheduleWords'
import { useSendState } from './sendState'
import { useFavoritePrompts } from './useFavoritePrompts'
import { useFavoriteTickets } from './useFavoriteTickets'
import { useFavorites } from './useFavorites'
import { useNoticeLink, useSendPrompt } from './useSendPrompt'
import { useOrder } from './useOrder'

/**
 * Favorites on both tabs: at most one prompt above the list (useFavoritePrompts), on Favorites the
 * tickets (ready ones first) and the reminder, a favorite's sheet and the reminder's settings. A favorite
 * used goes into the cart, asking first if the cart has products, then to the review to check and send.
 */
/** `row`: the favorites themselves, as tickets; off on Products, where only the prompts above them show. */
const { row = true } = defineProps<{ row?: boolean }>()

const { t, locale } = useI18n()
const router = useRouter()
const order = useOrder()
const sendState = useSendState(order)
const favorites = useFavorites(order)

const favoriteSheet = useTemplateRef('favoriteSheet')
const reminderSheet = useTemplateRef('reminderSheet')
const replace = useTemplateRef('replace')
const openId = ref<string>()
/** Opened from its ticket's ⋯, for its name and days only. */
const editing = ref(false)
const failed = ref(false)

const say = (days: readonly Weekday[], at: string) => `${sayDays(days, locale.value)} · ${sayTime(at, locale.value)}`
const readyIds = computed(() => new Set(favorites.ready.value.map((favorite) => favorite.id)))
/** What the business lets this client's people use: a feature it turned off does not show. */
const features = order.features
const tickets = useFavoriteTickets(order, favorites, readyIds, say)
const shownItems = computed(() => (features.value.favorites ? tickets.items.value : []))
const reminderWords = computed(() => (favorites.reminder.value ? say(favorites.reminder.value.days, favorites.reminder.value.at) : null))
const showRow = computed(() => order.may.value.place && (shownItems.value.length > 0 || (features.value.reminders && favorites.reminder.value !== null)))
const { sendPrompt, answering, answerFailed, answer } = useSendPrompt(order, favorites)
const { firstReady, suggestion, closeSuggestion, offer, closeOffer } = useFavoritePrompts(order, favorites, sendPrompt)

const opened = computed(() => favorites.shown(openId.value, readyIds.value))

function open(id: string, edit = false) {
  openId.value = id
  editing.value = edit
  failed.value = false
  favoriteSheet.value?.open()
}
/** From its ticket: into the cart, then to the review; or set aside for today. */
function review(id: string) {
  openId.value = id
  use()
}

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
const setReminder = (values: { days: Weekday[]; at: string }) => {
  const reminder: Reminder = { locationId: locationId(), ...values }
  return run(() => favorites.write.mutateAsync({ kind: 'reminder', reminder }), () => reminderSheet.value?.close())
}
function openReminder() {
  failed.value = false
  const start = favorites.reminder.value ?? favorites.pattern.value ?? { days: [], at: DEFAULT_TIME }
  reminderSheet.value?.open({ days: start.days, at: start.at })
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
    v-if="firstReady"
    :name="firstReady.name"
    :more="favorites.ready.value.length - 1"
    :locked="sendState.locked.value"
    @use="sendReady"
    @skip="skipReady"
    @open="open(firstReady.id)"
  />
  <FavoriteOffer
    v-if="suggestion"
    :times="suggestion.times"
    :names="suggestion.names"
    :more="suggestion.more"
    :saving="favorites.write.isPending.value"
    @accept="favorites.keepSuggestion"
    @close="closeSuggestion(suggestion.key)"
  />
  <ReminderOffer
    v-else-if="offer"
    :days="offer.days"
    :at="offer.at"
    :saving="favorites.write.isPending.value"
    @accept="setReminder({ days: offer.raw.days, at: offer.raw.at })"
    @change="openReminder"
    @close="closeOffer"
  />
  <FavoriteTickets
    v-if="row && showRow"
    :tickets="shownItems"
    :removed="tickets.later.waiting.value"
    :locked="sendState.locked.value || !!order.change.value"
    :reminder="features.reminders ? reminderWords : undefined"
    @review="review"
    @skip="tickets.skipTicket"
    @edit="(id) => open(id, true)"
    @undo="tickets.later.undo"
    @reminder="openReminder"
  />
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
  <ReminderSheet ref="reminderSheet" :on="favorites.reminder.value !== null" :saving="favorites.write.isPending.value" :failed="failed" @save="setReminder" />
  <ReplaceOrderDialog ref="replace" :product-count="order.summary.value.productCount" @replace="apply" />
</template>
