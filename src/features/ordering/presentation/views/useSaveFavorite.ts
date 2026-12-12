import { laterToday, nextSend } from '@core/favorites'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFavoritesQuery, useFavoritesWrite } from '../../data/favoriteQueries'
import type { FavoriteChoice } from '../../model'
import type SaveFavoriteSheet from '../components/SaveFavoriteSheet.vue'
import type UpdateFavoriteSheet from '../components/UpdateFavoriteSheet.vue'
import { sayDays, sayTime } from '../components/scheduleWords'
import type { useOrder } from './useOrder'
import { useWentOut } from './useWentOut'

const sameLines = (a: readonly { productId: string; quantity: number }[], b: readonly { productId: string; quantity: number }[]) => {
  const key = (lines: readonly { productId: string; quantity: number }[]) => JSON.stringify([...lines].sort((x, y) => x.productId.localeCompare(y.productId)).map((line) => [line.productId, line.quantity]))
  return key(a) === key(b)
}

/**
 * The order in hand and favorites: kept as a new favorite under a name, which starts as its delivery
 * day's ("Friday order"); or, filled from a favorite and changed since, that favorite updated with
 * its products. Once done, the button says so until a quantity changes. Also which favorite it came
 * from, and the time that favorite still sends on its own today, with the way to stop that send.
 */
export function useSaveFavorite(order: ReturnType<typeof useOrder>) {
  const sheet = ref<InstanceType<typeof SaveFavoriteSheet>>()
  const confirmUpdate = ref<InstanceType<typeof UpdateFavoriteSheet>>()
  const write = useFavoritesWrite()
  const kept = useFavoritesQuery(order.locationId)
  const failed = ref(false)
  const savedAs = ref<string>()
  const updatedAs = ref<string>()
  const updateFailed = ref(false)

  const lines = computed(() => order.lines.value.map(({ product, quantity }) => ({ productId: product.id, quantity })))
  const linesKey = computed(() => JSON.stringify(lines.value))

  /** The favorite the order was filled from, while it still exists; not for a sent order being changed. */
  const from = computed(() => {
    const id = order.draft.value?.favorite
    if (!id || order.change.value || !order.features.value.favorites) return undefined
    return kept.data.value?.favorites.find((favorite) => favorite.id === id)
  })
  /** Its products as the cart would take them: those still listed. */
  const fromLines = computed(() => from.value?.lines.filter((line) => order.productsById.value.has(line.productId)) ?? [])

  /** When the favorite it came from last went out: today, or earlier this week for one without days (owner, 2026-12-12). */
  const sayWentOut = useWentOut()
  const wentOut = computed(() => (from.value && kept.data.value ? sayWentOut(from.value, kept.data.value.sends, kept.data.value.timeZone) : undefined))

  /** The time it still sends on its own today, where that is allowed and it has not gone. */
  const sendsToday = computed(() => {
    const favorite = from.value
    const data = kept.data.value
    const features = order.features.value
    if (!favorite?.autoSend || !data || !features.autoSend || !features.schedules) return undefined
    if (!laterToday(favorite, data.skips, data.timeZone, new Date())) return undefined
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: data.timeZone }).format(new Date())
    const gone = data.sends.some((send) => send.favoriteId === favorite.id && send.day === today && (send.status === 'sent' || send.status === 'not_sent'))
    return gone ? undefined : favorite.at
  })

  /**
   * How the favorite in hand goes, for the order beside (owner, 2026-12-12): Auto-order when it sends on its own, else
   * Scheduled; when it next goes ("Tue, Dec 15 · 9:00 AM") and on which days. None for one without days.
   */
  const { t, locale } = useI18n()
  const schedule = computed(() => {
    const favorite = from.value
    const data = kept.data.value
    const features = order.features.value
    if (!favorite || !data || favorite.days.length === 0 || !features.schedules) return undefined
    const next = nextSend(favorite, data.skips, data.timeZone, new Date())
    const day = next && new Intl.DateTimeFormat(locale.value, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${next.day}T12:00:00Z`))
    return {
      kind: favorite.autoSend !== undefined && features.autoSend ? ('auto' as const) : ('scheduled' as const),
      ...(day ? { next: `${day}${t('order.summary.separator')}${sayTime(favorite.at, locale.value)}` } : {}),
      repeat: t('favorites.desk.every', { days: sayDays(favorite.days, locale.value) }),
    }
  })

  /** What updating the favorite would change, counted for the question asked first. */
  const changes = computed(() => {
    const before = new Map(fromLines.value.map((line) => [line.productId, line.quantity]))
    const after = new Map(lines.value.map((line) => [line.productId, line.quantity]))
    return {
      added: [...after.keys()].filter((id) => !before.has(id)).length,
      removed: [...before.keys()].filter((id) => !after.has(id)).length,
      changed: [...after].filter(([id, quantity]) => before.has(id) && before.get(id) !== quantity).length,
    }
  })

  /** A favorite it came from is changed only once the person says yes (owner, 2026-12-12). */
  function ask() {
    if (from.value) {
      updateFailed.value = false
      confirmUpdate.value?.open()
      return
    }
    failed.value = false
    sheet.value?.open()
  }

  async function save(name: string) {
    const locationId = order.locationId.value
    if (!locationId || lines.value.length === 0) return
    failed.value = false
    const key = linesKey.value
    try {
      await write.mutateAsync({ kind: 'save', favorite: { id: crypto.randomUUID(), locationId, name, lines: lines.value } })
      savedAs.value = key
      sheet.value?.close()
    } catch {
      failed.value = true
    }
  }

  /** The favorite it came from, with the products and quantities in hand. */
  async function update() {
    const favorite = from.value
    if (!favorite || lines.value.length === 0 || write.isPending.value) return
    updateFailed.value = false
    const key = linesKey.value
    try {
      await write.mutateAsync({ kind: 'lines', id: favorite.id, lines: lines.value, locationId: favorite.locationId })
      updatedAs.value = key
      confirmUpdate.value?.close()
    } catch {
      updateFailed.value = true
    }
  }

  /** Today's send on its own stopped: set aside for today, as Not today does. */
  const stopToday = () => from.value && write.mutateAsync({ kind: 'skip', id: from.value.id, locationId: from.value.locationId })

  const state = computed<FavoriteChoice | undefined>(() => {
    if (!order.features.value.favorites || !order.clearable.value || lines.value.length === 0 || !order.may.value.place) return undefined
    if (from.value) {
      if (updatedAs.value === linesKey.value) return 'updated'
      if (sameLines(lines.value, fromLines.value)) return undefined
      return updateFailed.value ? 'updateFailed' : 'update'
    }
    return savedAs.value === linesKey.value ? 'saved' : 'can'
  })

  return { sheet, confirmUpdate, changes, updateFailed, update, write, failed, lines, ask, save, state, from, wentOut, sendsToday, stopToday, schedule }
}
