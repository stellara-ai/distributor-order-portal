import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFavoritesWrite } from '../../data/favoriteQueries'
import type { OrderInHand } from '../../model'
import type SaveFavoriteSheet from '../components/SaveFavoriteSheet.vue'
import type { useOrder } from './useOrder'

/**
 * The order in hand, kept as a favorite: its products and quantities under a name, which starts as
 * its delivery day's ("Friday order"). Once saved, the button says so until a quantity changes.
 */
export function useSaveFavorite(order: ReturnType<typeof useOrder>) {
  const { t, locale } = useI18n()
  const sheet = ref<InstanceType<typeof SaveFavoriteSheet>>()
  const write = useFavoritesWrite()
  const failed = ref(false)
  const savedAs = ref<string>()

  const lines = computed(() => order.lines.value.map(({ product, quantity }) => ({ productId: product.id, quantity })))
  const linesKey = computed(() => JSON.stringify(lines.value))

  function ask() {
    failed.value = false
    const date = order.deliveryDate.value
    const day = new Intl.DateTimeFormat(locale.value, { weekday: 'long', timeZone: 'UTC' }).format(date ? new Date(`${date}T12:00:00Z`) : new Date())
    sheet.value?.open(t('favorites.defaultName', { day }))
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

  const state = computed<OrderInHand['favorite']>(() => {
    if (!order.features.value.favorites || !order.clearable.value || lines.value.length === 0 || !order.may.value.place) return undefined
    return savedAs.value === linesKey.value ? 'saved' : 'can'
  })

  return { sheet, write, failed, lines, ask, save, state }
}
