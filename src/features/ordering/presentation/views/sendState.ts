import { computed, inject, type InjectionKey, type Ref, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { useConnection } from '@/shared/connection'
import { useFindSubmitted, useSendsInFlight } from '../../data/queries'
import type { useOrder } from './useOrder'

/**
 * What is known about the last press of Send for the location in view. From Send
 * until the office is known to have the order, or known not to, the order is locked
 * on the device: a change made in between could never reach the office, because a
 * retry is always the order first sent.
 *
 * - `sending`: the request is in the air.
 * - `checking`: asking the office whether it arrived.
 * - `waiting`: no connection, so it cannot be asked yet.
 * - `checkFailed`: the question itself failed; the person can ask again.
 */
export type SendState = 'idle' | 'sending' | 'checking' | 'waiting' | 'checkFailed'

type Order = ReturnType<typeof useOrder>

// One answer for every ordering screen: a check started on one screen is seen on the next.
const checking = ref(false)
const checkFailed = ref(false)
/** The location whose last send is known not to have arrived, until it sends again or closes the notice. */
const notSentAt = ref<string>()

/** Provided by the ordering frame, so each row's controls know to hold still. */
export const orderLockedKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('order-locked')

/** Whether the order in view is locked while its send is resolved. False outside an ordering screen. */
export function useOrderLocked(): Readonly<Ref<boolean>> {
  return inject(orderLockedKey, ref(false))
}

export function useSendState(order: Order) {
  const router = useRouter()
  const online = useConnection()
  const inFlight = useSendsInFlight()
  const findSubmitted = useFindSubmitted()

  const locked = computed(() => order.draft.value?.sending === true)

  const state = computed<SendState>(() => {
    if (!locked.value) return 'idle'
    if (inFlight.value > 0) return 'sending'
    if (checking.value) return 'checking'
    if (!online.value) return 'waiting'
    return checkFailed.value ? 'checkFailed' : 'checking'
  })

  /** True where the office is known not to have the order last sent from this location. */
  const notSent = computed(() => !locked.value && notSentAt.value !== undefined && notSentAt.value === order.locationId.value)

  /** Pressing Send: the order locks before the request leaves. */
  function begin(locationId: string) {
    checkFailed.value = false
    notSentAt.value = undefined
    order.drafts.markSending(locationId)
  }

  /** Asks the office whether the locked order arrived, and settles it either way. */
  async function check() {
    const locationId = order.locationId.value
    const submitKey = order.draft.value?.submitKey
    if (!locationId || !submitKey || checking.value) return
    checking.value = true
    checkFailed.value = false
    try {
      const found = await findSubmitted(submitKey)
      // The send may have settled by itself while the question was out.
      const draft = order.drafts.draftFor(locationId)
      if (!draft.sending || draft.submitKey !== submitKey) return
      if (found) {
        order.drafts.clear(locationId)
        await router.replace({ name: 'order-sent', params: { reference: found.reference } })
      } else {
        order.drafts.unlock(locationId)
        notSentAt.value = locationId
      }
    } catch (error) {
      // The screen offers "Check again"; the cause is kept for whoever investigates.
      console.error('Checking whether the order reached the office failed', error)
      checkFailed.value = true
    } finally {
      checking.value = false
    }
  }

  function dismissNotSent() {
    notSentAt.value = undefined
  }

  return { state, locked, notSent, begin, check, dismissNotSent }
}

/**
 * Settles a locked order without being asked: when the app opens on one, when a send
 * ends without an answer, and when the connection comes back. Called once, by the
 * ordering frame.
 */
export function useResolveSends(send: ReturnType<typeof useSendState>) {
  const online = useConnection()
  const inFlight = useSendsInFlight()
  // A check that failed while the connection was down is asked again when it returns;
  // "Check again" is for a check that fails with the connection up.
  watch(online, (isOnline) => {
    if (isOnline) checkFailed.value = false
  })
  watch(
    () => send.locked.value && inFlight.value === 0 && online.value && !checkFailed.value,
    (shouldCheck) => {
      if (shouldCheck) send.check()
    },
    { immediate: true },
  )
}
