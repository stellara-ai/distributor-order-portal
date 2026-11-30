import { computed, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'

import { canAskToCancel } from '@core/cancelRequest'

import { isNotAllowed } from '@/shared/notAllowed'
import { useAskToCancel } from '../../data/queries'
import type { PastOrder } from '../../model'
import type { useOrder } from './useOrder'

/**
 * Asking the office to cancel a sent order, or taking that back. The screen holds the
 * dialog as `cancelDialog`. Asking leaves any change being made to the order.
 */
export function useCancelRequest(order: ReturnType<typeof useOrder>) {
  const router = useRouter()
  const mutation = useAskToCancel()
  const dialog = useTemplateRef<{ open: () => void; close: () => void }>('cancelDialog')

  /** Not while a change to it is being sent; nor again once the office has kept it. */
  function canAsk(past: PastOrder | undefined): boolean {
    return past !== undefined && canAskToCancel(past) && order.draft.value?.sending !== true
  }

  function open() {
    mutation.reset()
    dialog.value?.open()
  }

  async function send(past: PastOrder, cancel: boolean): Promise<boolean> {
    if (mutation.isPending.value) return false
    try {
      await mutation.mutateAsync({ locationId: past.locationId, reference: past.reference, cancel })
      return true
    } catch {
      // The mutation keeps the failure, which the screen shows; its cause is logged where it is sent.
      return false
    }
  }

  async function ask(past: PastOrder) {
    if (!(await send(past, true))) return
    dialog.value?.close()
    if (order.change.value?.reference === past.reference) order.leaveChange()
    router.push({ name: 'order-history', query: { order: past.reference } })
  }

  /** The order whose request could not be taken back, to say it beside its button. */
  const withdrawFailed = computed(() => (mutation.isError.value && mutation.variables.value?.cancel === false ? mutation.variables.value.reference : undefined))

  /** The order whose request is being taken back right now. */
  const withdrawing = computed(() => (mutation.isPending.value && mutation.variables.value?.cancel === false ? mutation.variables.value.reference : undefined))

  return { canAsk, open, withdrawFailed, withdrawing, ask, withdraw: (past: PastOrder) => send(past, false), busy: mutation.isPending, failed: mutation.isError, refused: computed(() => isNotAllowed(mutation.error.value)) }
}
