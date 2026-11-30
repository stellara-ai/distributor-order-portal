import { storeToRefs } from 'pinia'
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'

import { useConnection } from '@/shared/connection'
import { useFindSubmitted, useSendsInFlight } from '../../data/queries'
import type { SendState } from '../../model'
import { useSendsStore } from '../../state/sends'
import type { useOrder } from './useOrder'

/*
 * From Send until the office is known to have the order, or known not to, the order
 * is locked on the device: a change made in between could never reach the office,
 * because a retry is always the order first sent.
 */

type Order = ReturnType<typeof useOrder>

export function useSendState(order: Order) {
  const router = useRouter()
  const online = useConnection()
  const inFlight = useSendsInFlight()
  const findSubmitted = useFindSubmitted()
  const { checking, checkFailed, notSentAt, notAllowedAt } = storeToRefs(useSendsStore())

  const locked = computed(() => order.draft.value?.sending === true)
  /** Another tab pressed Send and is settling it. */
  const elsewhere = computed(() => order.draftKey.value !== undefined && order.drafts.sendingElsewhere(order.draftKey.value))

  const state = computed<SendState>(() => {
    if (!locked.value) return 'idle'
    if (inFlight.value > 0 || elsewhere.value) return 'sending'
    if (checking.value) return 'checking'
    if (!online.value) return 'waiting'
    return checkFailed.value ? 'checkFailed' : 'checking'
  })

  /** Nothing on the order can change: its send is being settled, or the office closed it to changes. */
  // Where the person may only view, nothing is added or changed.
  const held = computed(() => locked.value || order.changeClosed.value || !order.may.value.place)

  /** True where the office is known not to have the order last sent, unless there is no sending it again. */
  const notSent = computed(() => !locked.value && notSentAt.value !== undefined && notSentAt.value === order.draftKey.value && !order.changeClosed.value)

  /** The server refused the last send: this person may not send or change it here. */
  const notAllowed = computed(() => !locked.value && notAllowedAt.value !== undefined && notAllowedAt.value === order.draftKey.value)

  /** The server answered no to this person: nothing arrived, so the order opens again at once. */
  function refused(key: string) {
    order.drafts.unlock(key)
    notAllowedAt.value = key
  }

  /** Pressing Send: the order locks before the request leaves. */
  function begin(key: string) {
    checkFailed.value = false
    notSentAt.value = undefined
    notAllowedAt.value = undefined
    order.drafts.markSending(key)
  }

  /** Asks the office whether the locked order arrived, and settles it either way. */
  async function check() {
    const key = order.draftKey.value
    const submitKey = order.draft.value?.submitKey
    if (!key || !submitKey || checking.value) return
    checking.value = true
    checkFailed.value = false
    try {
      const found = await findSubmitted(submitKey)
      // The send may have settled by itself while the question was out.
      const draft = order.drafts.draftFor(key)
      if (!draft.sending || draft.submitKey !== submitKey) return
      if (found) {
        order.drafts.clear(key)
        await router.replace({ name: 'order-sent', params: { reference: found.reference } })
      } else {
        order.drafts.unlock(key)
        notSentAt.value = key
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
    notAllowedAt.value = undefined
  }

  return { state, locked, held, elsewhere, notSent, notAllowed, begin, refused, check, dismissNotSent }
}

/**
 * Settles a locked order without being asked: when the app opens on one, when a send
 * ends without an answer, and when the connection comes back. Called once, by the
 * ordering frame.
 */
export function useResolveSends(send: ReturnType<typeof useSendState>) {
  const online = useConnection()
  const inFlight = useSendsInFlight()
  const { checkFailed } = storeToRefs(useSendsStore())
  // A check that failed while the connection was down is asked again when it returns;
  // "Check again" is for a check that fails with the connection up.
  watch(online, (isOnline) => {
    if (isOnline) checkFailed.value = false
  })
  watch(
    () => send.locked.value && !send.elsewhere.value && inFlight.value === 0 && online.value && !checkFailed.value,
    (shouldCheck) => {
      if (shouldCheck) send.check()
    },
    { immediate: true },
  )
}
