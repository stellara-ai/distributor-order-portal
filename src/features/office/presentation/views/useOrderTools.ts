import { computed, type Ref } from 'vue'

import type { CorrectionMethod } from '@core/order'
import { useOrderHistoryQuery, useSignatureQuery } from '../../data/queries'
import type { OfficeOrder, ReasonPick } from '../../model'
import { useInvoice } from './useInvoice'
import { useInvoiceCorrection } from './useInvoiceCorrection'
import type { useOffice } from './useOffice'

/**
 * What every screen showing one order offers beside its lines, the same on the phone's order, the
 * phone's queue and the desk: its invoice, its history, its signature, Void invoice and Cancel order.
 */
export function useOrderTools(order: Ref<OfficeOrder | undefined>, office: ReturnType<typeof useOffice>) {
  const invoice = useInvoice(order)
  const steps = useOrderHistoryQuery(order)
  const signature = useSignatureQuery(computed(() => order.value?.signed?.filter((record) => record.signaturePath).at(-1)?.signaturePath))
  const correction = useInvoiceCorrection()

  /** The invoice's number, when it is ready and the person may void it. */
  const correctable = computed(() => (office.may.value.invoice && invoice.state.value?.kind === 'ready' ? invoice.state.value.number : undefined))
  /** Void invoice's words, once its invoice is ready and the person may void it. */
  const voidLabel = computed(() => (correctable.value === undefined ? undefined : correction.label(correctable.value)))

  /** Resolves to whether it worked; the sheet says a failure. */
  async function voidIt(pick: ReasonPick, method: CorrectionMethod, cancel: boolean): Promise<boolean> {
    return order.value !== undefined && (await correction.correct(order.value, pick, method, cancel))
  }
  async function cancelIt(pick: ReasonPick): Promise<boolean> {
    return order.value !== undefined && (await office.cancelOrder(order.value, pick))
  }

  return { invoice, steps, signature, correction, correctable, voidLabel, voidIt, cancelIt }
}
