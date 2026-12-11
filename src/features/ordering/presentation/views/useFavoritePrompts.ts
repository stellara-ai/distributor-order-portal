import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { AppLocale } from '@/shared/i18n'
import { usePreferencesStore } from '@/shared/preferences'
import type { useFavorites } from './useFavorites'
import type { useOrder } from './useOrder'

/**
 * The one prompt above the list, after an automatic send that asks: a favorite ready to send, then an
 * order sent again and again offered as a favorite, which once declined here stays away. The reminder
 * is set only from the clock in the top bar (owner, 2026-12-11).
 */
export function useFavoritePrompts(order: ReturnType<typeof useOrder>, favorites: ReturnType<typeof useFavorites>, sendPrompt: Ref<unknown>) {
  const { locale } = useI18n()
  const preferences = usePreferencesStore()
  const features = order.features

  const firstReady = computed(() => (!sendPrompt.value && order.may.value.place && !order.change.value && features.value.schedules ? favorites.ready.value[0] : undefined))
  /** An order sent again and again, offered as a favorite until kept or declined here. */
  const suggestion = computed(() => {
    const found = favorites.suggestion.value
    const id = order.locationId.value
    if (sendPrompt.value || firstReady.value || !found || !id || preferences.favoriteOfferClosed.includes(`${id}:${found.key}`)) return undefined
    const names = found.lines.flatMap((line) => order.productsById.value.get(line.productId)?.name[locale.value as AppLocale] ?? [])
    return { times: found.times, key: `${id}:${found.key}`, names: names.slice(0, 3), more: Math.max(0, names.length - 3) }
  })
  const closeSuggestion = (key: string) => (preferences.favoriteOfferClosed = [...preferences.favoriteOfferClosed.slice(-49), key])

  return { firstReady, suggestion, closeSuggestion }
}
