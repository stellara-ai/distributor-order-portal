import { computed, ref, type Ref } from 'vue'

import { ConnectionError } from '@/shared/connectionError'
import { randomId } from '@/shared/deviceStorage'
import { usePrintersQuery, usePrintInvoice } from '../../data/queries'
import type { PrintState } from '../../model/printing'

/**
 * Printing the open order's invoice: the printers it can be sent to, and what became of each
 * send. Opening the dialog starts afresh, so printing again is always a choice.
 */
export function usePrinting(reference: Ref<string | undefined>) {
  const list = usePrintersQuery()
  const send = usePrintInvoice()
  const printers = computed(() => list.data.value ?? [])
  const states = ref<Record<string, PrintState | undefined>>({})
  /** One key for each printer while the dialog is open, so a second press or a retry is the same print. */
  let keys: Record<string, string> = {}

  function start() {
    states.value = {}
    keys = {}
  }

  async function print(printerId: string): Promise<void> {
    const order = reference.value
    if (!order || states.value[printerId] === 'sending' || states.value[printerId] === 'sent') return
    const submitKey = (keys[printerId] ??= randomId())
    const opened = keys
    const show = (state: PrintState) => {
      // The dialog may have been opened again, for another print.
      if (keys === opened) states.value = { ...states.value, [printerId]: state }
    }
    show('sending')
    try {
      show(await send.mutateAsync({ reference: order, printerId, submitKey }))
    } catch (error) {
      show(error instanceof ConnectionError ? 'offline' : 'failed')
    }
  }

  return { printers, states, start, print }
}
