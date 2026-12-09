<script setup lang="ts">
import { DEFAULT_TIME, favoriteTimes, type Reminder } from '@core/favorites'
import type { Weekday } from '@core/ordering'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import type { AppLocale } from '@/shared/i18n'
import { useFormat } from '@/shared/format'
import { usePreferencesStore } from '@/shared/preferences'
import FavoriteSheet, { type FavoriteShown } from '../components/FavoriteSheet.vue'
import FavoriteOffer from '../components/FavoriteOffer.vue'
import FavoritesRow from '../components/FavoritesRow.vue'
import ReadyBanner from '../components/ReadyBanner.vue'
import ReminderOffer from '../components/ReminderOffer.vue'
import ReminderSheet from '../components/ReminderSheet.vue'
import ReplaceOrderDialog from '../components/ReplaceOrderDialog.vue'
import { sayDays, sayTime } from '../components/scheduleWords'
import { useSendState } from './sendState'
import { useFavorites } from './useFavorites'
import { useOrder } from './useOrder'

/**
 * Favorites and the reminder on the usual list: at most one prompt above them (a favorite ready to send,
 * then an order sent again and again offered as a favorite, then the reminder offered), the row of favorites (ready ones first), a favorite's
 * sheet, the reminder offered from the location's own orders, and its settings. A favorite used goes
 * into the cart, asking first if the cart has products, then to the review to check and send.
 */
const { locale } = useI18n()
const format = useFormat()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const order = useOrder()
const sendState = useSendState(order)
const favorites = useFavorites(order)

const favoriteSheet = useTemplateRef('favoriteSheet')
const reminderSheet = useTemplateRef('reminderSheet')
const replace = useTemplateRef('replace')
const openId = ref<string>()
const failed = ref(false)

const say = (days: readonly Weekday[], at: string) => `${sayDays(days, locale.value)} · ${sayTime(at, locale.value)}`
const readyIds = computed(() => new Set(favorites.ready.value.map((favorite) => favorite.id)))
const items = computed(() =>
  [...favorites.favorites.value]
    .sort((a, b) => Number(readyIds.value.has(b.id)) - Number(readyIds.value.has(a.id)))
    .map((favorite) => ({ id: favorite.id, name: favorite.name, products: favorite.lines.length, ready: readyIds.value.has(favorite.id), ...(favorite.days.length > 0 && features.value.schedules ? { schedule: say(favorite.days, favorite.at) } : {}) })),
)
/** What the business lets this client's people use: a feature it turned off does not show. */
const features = order.features
const shownItems = computed(() => (features.value.favorites ? items.value : []))
const reminderWords = computed(() => (favorites.reminder.value ? say(favorites.reminder.value.days, favorites.reminder.value.at) : null))
const showRow = computed(() => order.may.value.place && (shownItems.value.length > 0 || (features.value.reminders && favorites.reminder.value !== null)))
const firstReady = computed(() => (order.may.value.place && !order.change.value && features.value.schedules ? favorites.ready.value[0] : undefined))
/** An order sent again and again, offered as a favorite until kept or declined here. */
const suggestion = computed(() => {
  const found = favorites.suggestion.value
  const id = order.locationId.value
  if (firstReady.value || !found || !id || preferences.favoriteOfferClosed.includes(`${id}:${found.key}`)) return undefined
  const names = found.lines.flatMap((line) => order.productsById.value.get(line.productId)?.name[locale.value as AppLocale] ?? [])
  return { times: found.times, key: `${id}:${found.key}`, names: names.slice(0, 3), more: Math.max(0, names.length - 3) }
})
const closeSuggestion = (key: string) => (preferences.favoriteOfferClosed = [...preferences.favoriteOfferClosed.slice(-49), key])
const offer = computed(() => {
  if (firstReady.value || suggestion.value) return undefined
  const pattern = favorites.pattern.value
  const locationId = order.locationId.value
  if (!pattern || !locationId || !order.may.value.place || preferences.reminderOfferClosed.includes(locationId)) return undefined
  return { ...pattern, days: sayDays(pattern.days, locale.value), at: sayTime(pattern.at, locale.value), raw: pattern }
})

const opened = computed((): FavoriteShown | undefined => {
  const favorite = favorites.favorites.value.find((kept) => kept.id === openId.value)
  if (!favorite) return undefined
  const lines = favorite.lines.flatMap((line) => {
    const product = order.productsById.value.get(line.productId)
    return product ? [{ id: line.productId, name: product.name[locale.value as AppLocale], amount: `${format.quantity(line.quantity)} ${product.unit[locale.value as AppLocale]}` }] : []
  })
  return { id: favorite.id, name: favorite.name, ready: readyIds.value.has(favorite.id), days: favorite.days, at: favorite.at, lines, missing: favorite.lines.length - lines.length }
})

function open(id: string) {
  openId.value = id
  failed.value = false
  favoriteSheet.value?.open()
}

// A notice's link opens its favorite: /order?favorite=…
watch(
  () => [route.query.favorite, favorites.favorites.value.length] as const,
  ([id]) => {
    if (typeof id !== 'string' || !favorites.favorites.value.some((favorite) => favorite.id === id)) return
    open(id)
    router.replace({ query: { ...route.query, favorite: undefined } })
  },
  { immediate: true },
)

/** Into the cart, then to the review. */
function apply() {
  const favorite = favorites.favorites.value.find((kept) => kept.id === openId.value)
  const key = order.draftKey.value
  if (!favorite || !key || order.change.value) return
  order.drafts.replaceQuantities(key, favorites.quantitiesOf(favorite))
  favoriteSheet.value?.close()
  router.push({ name: 'order-review' })
}
function use() {
  if (sendState.locked.value || order.change.value) return
  if (order.isEmpty.value) apply()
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
function sendReady() {
  if (!firstReady.value) return
  openId.value = firstReady.value.id
  use()
}
function skipReady() {
  if (!firstReady.value) return
  openId.value = firstReady.value.id
  skip()
}
const skip = () => openId.value && run(() => favorites.write.mutateAsync({ kind: 'skip', id: openId.value as string, locationId: locationId() }), () => favoriteSheet.value?.close())
const remove = () => openId.value && run(() => favorites.write.mutateAsync({ kind: 'remove', id: openId.value as string, locationId: locationId() }), () => favoriteSheet.value?.close())
const setReminder = (values: { days: Weekday[]; at: string }) => {
  const reminder: Reminder = { locationId: locationId(), ...values }
  return run(() => favorites.write.mutateAsync({ kind: 'reminder', reminder }), () => reminderSheet.value?.close())
}
function openReminder() {
  failed.value = false
  const start = favorites.reminder.value ?? favorites.pattern.value ?? { days: [], at: DEFAULT_TIME }
  reminderSheet.value?.open({ days: start.days, at: start.at })
}
function closeOffer() {
  const id = order.locationId.value
  if (id) preferences.reminderOfferClosed = [...preferences.reminderOfferClosed, id]
}
</script>

<template>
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
  <FavoritesRow v-if="showRow" :items="shownItems" :reminder="features.reminders ? reminderWords : undefined" @open="open" @reminder="openReminder" />
  <FavoriteSheet
    ref="favoriteSheet"
    :favorite="opened"
    :saving="favorites.write.isPending.value"
    :failed="failed"
    :locked="sendState.locked.value || !!order.change.value"
    :schedules="features.schedules"
    :times="favoriteTimes(order.session.data.value?.cutoff)"
    :cutoff="order.session.data.value?.cutoff ?? null"
    @use="use"
    @skip="skip"
    @remove="remove"
    @save="save"
  />
  <ReminderSheet ref="reminderSheet" :on="favorites.reminder.value !== null" :saving="favorites.write.isPending.value" :failed="failed" @save="setReminder" />
  <ReplaceOrderDialog ref="replace" :product-count="order.summary.value.productCount" @replace="apply" />
</template>
