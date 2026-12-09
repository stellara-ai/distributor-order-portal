import type { SendAnswer } from '@core/scheduledSends'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { useFormat } from '@/shared/format'
import { sayTime } from '../components/scheduleWords'
import { heldQuestion } from '../components/sendWords'
import type { useFavorites } from './useFavorites'
import type { useOrder } from './useOrder'

/**
 * Today's send of a favorite that sends on its own, when it waits on someone: held and asking (send
 * it, or not), or about to go (stop this one, or the schedule). Said in one sentence, and answered here.
 */
export function useSendPrompt(order: ReturnType<typeof useOrder>, favorites: ReturnType<typeof useFavorites>) {
  const { t, locale } = useI18n()
  const format = useFormat()

  /** Today's send waiting on someone, said in a sentence: before every other prompt. */
  const sendPrompt = computed(() => {
    const send = favorites.openSend.value
    if (!send || order.change.value) return undefined
    const favorite = favorites.favorites.value.find((kept) => kept.id === send.favoriteId)
    const values = { name: send.favoriteName, date: send.deliveryDate ? format.day(send.deliveryDate) : '' }
    const words =
      send.status === 'held' ? heldQuestion(t, send, values) : t('favorites.auto.headsUpBanner', { ...values, time: favorite ? sayTime(favorite.at, locale.value) : '' })
    return { send, words, kind: send.status === 'held' ? ('held' as const) : ('heads_up' as const) }
  })
  const answering = ref(false)
  const answerFailed = ref(false)
  async function answer(what: SendAnswer) {
    const send = sendPrompt.value?.send
    if (!send || answering.value) return
    answering.value = true
    answerFailed.value = false
    try {
      await favorites.write.mutateAsync({ kind: 'answer', id: send.id, answer: what, locationId: order.locationId.value as string })
    } catch {
      answerFailed.value = true
    } finally {
      answering.value = false
    }
  }

  return { sendPrompt, answering, answerFailed, answer }
}

/** A notice's link opens its favorite: /order?favorite=…, or the favorite of a send: /order?send=… */
export function useNoticeLink(favorites: ReturnType<typeof useFavorites>, open: (id: string) => void) {
  const route = useRoute()
  const router = useRouter()
  watch(
    () => [route.query.favorite, route.query.send, favorites.favorites.value.length, favorites.sends.value.length] as const,
    ([favoriteId, sendId]) => {
      const id = typeof favoriteId === 'string' ? favoriteId : favorites.sends.value.find((send) => send.id === sendId)?.favoriteId
      if (!id || !favorites.favorites.value.some((favorite) => favorite.id === id)) return
      open(id)
      router.replace({ query: { ...route.query, favorite: undefined, send: undefined } })
    },
    { immediate: true },
  )
}
