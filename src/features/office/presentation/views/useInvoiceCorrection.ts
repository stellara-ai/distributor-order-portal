import { computed } from 'vue'

import type { CorrectionMethod } from '@core/order'
import { useCorrectInvoice, useOfficeSessionQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'

/**
 * Correcting an issued invoice as the order screens need it: the business's method (or "ask"), and
 * sending the order back to be invoiced, saying whether it worked. The order is then invoiced again as
 * any order is. Shared by the phone's order and the desk.
 */
export function useInvoiceCorrection() {
  const session = useOfficeSessionQuery()
  const correcting = useCorrectInvoice()

  const method = computed(() => session.data.value?.correctionMethod ?? 'void_and_replace')

  /** Resolves to whether it worked; a failure is said in the sheet. The person stays on the order. */
  async function correct({ reference, revision }: OfficeOrder, reason: string, chosen: CorrectionMethod): Promise<boolean> {
    if (correcting.isPending.value) return false
    try {
      await correcting.mutateAsync({ reference, revision, reason, ...(method.value === 'ask' ? { method: chosen } : {}) })
      return true
    } catch {
      return false
    }
  }

  return { method, correct, correctingBusy: correcting.isPending, correctFailed: correcting.isError }
}
