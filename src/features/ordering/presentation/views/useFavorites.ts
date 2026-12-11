import { clockAt, learnedPattern, nextSend, readyFavorites, repeatedOrder } from '@core/favorites'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { lineAmount } from '@core/money'

import { useFormat } from '@/shared/format'
import type { AppLocale } from '@/shared/i18n'
import { displayCase } from '@/shared/productName'
import type { FavoriteShown } from '../components/FavoriteSheet.vue'

import { useFavoritesQuery, useFavoritesWrite } from '../../data/favoriteQueries'
import type { KeptFavorite } from '../../data/favorites'
import { useHistoryQuery } from '../../data/queries'
import { askedQuantities } from '../../model/change'
import type { PastOrder } from '../../model'
import type { useOrder } from './useOrder'

type Order = ReturnType<typeof useOrder>

/**
 * The location's favorites as the screens use them: which order carries a star, which favorites are
 * ready to send now, the days and time a reminder would suit (from the location's own orders), and
 * the writes. The clock is read again each minute, so one comes ready while the screen is open.
 */
export function useFavorites(order: Order) {
  const { t, locale } = useI18n()
  const query = useFavoritesQuery(order.locationId)
  const history = useHistoryQuery(order.locationId)
  const write = useFavoritesWrite()
  const format = useFormat()

  const now = ref(new Date())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => (timer = setInterval(() => (now.value = new Date()), 60_000)))
  onBeforeUnmount(() => clearInterval(timer))

  const favorites = computed(() => query.data.value?.favorites ?? [])
  const timeZone = computed(() => query.data.value?.timeZone)
  const sentAts = computed(() => (history.data.value ?? []).filter((past) => past.status !== 'canceled').map((past) => past.sentAt))
  const features = order.features
  /** One that sends on its own, where that is allowed, is never "ready to send": it goes by itself. */
  const sendsItself = (favorite: KeptFavorite) => favorite.autoSend !== undefined && features.value.autoSend
  const ready = computed(() =>
    timeZone.value && features.value.schedules ? readyFavorites(favorites.value.filter((favorite) => !sendsItself(favorite)), query.data.value?.skips ?? [], sentAts.value, timeZone.value, now.value) : [],
  )
  const sends = computed(() => query.data.value?.sends ?? [])
  /** Today's send that waits on someone: one held and asking first, then one about to go. */
  const openSend = computed(() => {
    if (!order.may.value.place || !timeZone.value) return undefined
    const today = clockAt(timeZone.value, now.value).day
    const open = sends.value.filter((send) => send.status === 'held' || (send.status === 'heads_up' && send.day === today))
    return open.find((send) => send.status === 'held') ?? open[0]
  })
  const reminder = computed(() => query.data.value?.reminder ?? null)
  /** What a reminder would suit, offered while the person has none. */
  const pattern = computed(() => (timeZone.value && query.data.value && !reminder.value && features.value.reminders ? learnedPattern(sentAts.value, timeZone.value, now.value) : undefined))

  /** An order sent again and again that no favorite holds, offered to keep as one, its products still listed. */
  const suggestion = computed(() => {
    if (!timeZone.value || !query.data.value || !history.data.value || !features.value.suggestFavorites || !features.value.favorites || !order.may.value.place) return undefined
    const sent = history.data.value.filter((past) => past.status !== 'canceled').map((past) => ({ sentAt: past.sentAt, deliveryDate: past.deliveryDate, quantities: askedQuantities(past) }))
    const found = repeatedOrder(sent, favorites.value, timeZone.value, now.value)
    if (!found) return undefined
    const lines = found.lines.filter((line) => order.productsById.value.has(line.productId))
    return lines.length >= 2 ? { ...found, lines } : undefined
  })

  /** Keeps the suggested order as a favorite, named by its delivery day where it has one. */
  function keepSuggestion() {
    const found = suggestion.value
    const locationId = order.locationId.value
    if (!found || !locationId) return
    const name =
      found.weekday === undefined
        ? t('favorites.suggestedName')
        : t('favorites.defaultName', { day: new Intl.DateTimeFormat(locale.value, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 22 + found.weekday))) })
    write.mutate({ kind: 'save', favorite: { id: crypto.randomUUID(), locationId, name, lines: found.lines } })
  }

  const starredFrom = (past: PastOrder) => favorites.value.find((favorite) => favorite.fromOrder === past.reference && favorite.locationId === past.locationId)

  /** An order's star, where the person may order there. */
  function starOf(past: PastOrder): { on: boolean; scheduled: boolean } | undefined {
    if (!order.may.value.place || !query.data.value || !features.value.favorites) return undefined
    const kept = starredFrom(past)
    return { on: kept !== undefined, scheduled: (kept?.days.length ?? 0) > 0 }
  }

  /** Stars an order (its products and quantities, named by its delivery day), or takes the star off. */
  function toggleStar(past: PastOrder) {
    const kept = starredFrom(past)
    if (kept) {
      write.mutate({ kind: 'remove', id: kept.id, locationId: kept.locationId })
      return
    }
    const lines = Object.entries(askedQuantities(past))
      .filter(([, quantity]) => quantity > 0)
      .map(([productId, quantity]) => ({ productId, quantity }))
    if (lines.length === 0) return
    const day = new Intl.DateTimeFormat(locale.value, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${past.deliveryDate}T12:00:00Z`))
    write.mutate({ kind: 'save', favorite: { id: crypto.randomUUID(), locationId: past.locationId, name: t('favorites.defaultName', { day }), lines, fromOrder: past.reference } })
  }

  /** Today where the business is. */
  const today = computed(() => (timeZone.value ? clockAt(timeZone.value, now.value).day : undefined))
  /** When a favorite on days next goes (passing over days set aside), with today's day to say "today" by. */
  const nextOf = (favorite: KeptFavorite) => {
    if (!timeZone.value) return undefined
    const next = nextSend(favorite, query.data.value?.skips ?? [], timeZone.value, now.value)
    return next && { ...next, today: clockAt(timeZone.value, now.value).day }
  }
  /** A favorite's products still listed, at its quantities, as the cart would take them. */
  const quantitiesOf = (favorite: KeptFavorite): Record<string, number> =>
    Object.fromEntries(favorite.lines.filter((line) => order.productsById.value.has(line.productId)).map((line) => [line.productId, line.quantity]))

  /** One favorite as its sheet shows it: its products still listed, in the reader's words, its switch and its sends. */
  function shown(id: string | undefined, readyIds: ReadonlySet<string>): FavoriteShown | undefined {
    const favorite = favorites.value.find((kept) => kept.id === id)
    if (!favorite) return undefined
    const language = locale.value as AppLocale
    let total = 0
    let unpriced = false
    const lines = favorite.lines.flatMap((line) => {
      const product = order.productsById.value.get(line.productId)
      if (!product) return []
      if (product.unitPrice === null) unpriced = true
      else total += lineAmount(product.unitPrice, line.quantity)
      const [quantity, unit] = [format.quantity(line.quantity), displayCase(product.unit[language])]
      const photo = order.showPhotos.value ? product.photo : undefined
      return [{ id: line.productId, name: displayCase(product.name[language]), amount: `${quantity} ${unit}`, quantity, unit, ...(photo ? { photo } : {}) }]
    })
    // The switch shows from the start where the business allows sending on its own, off until the favorite has days (owner, 2026-12-12).
    const autoSend = features.value.autoSend && features.value.schedules ? { on: favorite.autoSend !== undefined, ...(favorite.autoSend ? { by: favorite.autoSend.by } : {}) } : undefined
    const kept = sends.value.filter((send) => send.favoriteId === favorite.id)
    return { id: favorite.id, name: favorite.name, ready: readyIds.has(favorite.id), days: favorite.days, at: favorite.at, lines, missing: favorite.lines.length - lines.length, sends: kept, ...(autoSend ? { autoSend } : {}), ...(!unpriced && lines.length > 0 ? { total: format.money(total) } : {}) }
  }

  return { query, write, shown, favorites, ready, sends, openSend, sendsItself, nextOf, today, reminder, pattern, suggestion, keepSuggestion, timeZone, starOf, toggleStar, quantitiesOf }
}
