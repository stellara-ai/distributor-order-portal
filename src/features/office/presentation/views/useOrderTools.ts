import { computed, type Ref } from 'vue'

import type { CorrectionMethod } from '@core/order'
import { useOrderHistoryQuery, useSignatureQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'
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
  /** Void invoice, where the person may invoice: pressable once the order is invoiced, a placeholder before. */
  const voiding = computed(() =>
    office.may.value.invoice && order.value ? { label: correction.label(correctable.value), on: correctable.value !== undefined && order.value.correcting === undefined } : undefined,
  )
  /** The same, faded, on an order beside it while it is swiped past. */
  const voidingAside = computed(() => (office.may.value.invoice ? { label: correction.label(), on: false } : undefined))

  /** Resolves to whether it worked; the sheet says a failure. */
  async function voidIt(reason: string, method: CorrectionMethod, cancel: boolean): Promise<boolean> {
    return order.value !== undefined && (await correction.correct(order.value, reason, method, cancel))
  }
  async function cancelIt(reason: string): Promise<boolean> {
    return order.value !== undefined && (await office.cancelOrder(order.value, reason))
  }

  return { invoice, steps, signature, correction, correctable, voiding, voidingAside, voidIt, cancelIt }
}
