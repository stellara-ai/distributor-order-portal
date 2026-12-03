import { computed } from 'vue'

import type { CorrectionMethod } from '@core/order'
import { useCorrectInvoice, useOfficeSessionQuery, useReissueInvoice } from '../../data/queries'
import type { OfficeOrder } from '../../model'

/**
 * Correcting an issued invoice as the order screens need it: the business's method (or "ask"),
 * opening the order again, and reissuing it, each saying whether it worked. Shared by the phone's
 * order, the phone queue and the desk.
 */
export function useInvoiceCorrection() {
  const session = useOfficeSessionQuery()
  const correcting = useCorrectInvoice()
  const reissuing = useReissueInvoice()

  const method = computed(() => session.data.value?.correctionMethod ?? 'void_and_replace')

  /** Resolves to whether it opened; a failure is said in the sheet. */
  async function correct({ reference, revision }: OfficeOrder, reason: string, chosen: CorrectionMethod): Promise<boolean> {
    if (correcting.isPending.value) return false
    try {
      await correcting.mutateAsync({ reference, revision, reason, ...(method.value === 'ask' ? { method: chosen } : {}) })
      return true
    } catch {
      return false
    }
  }

  async function reissue({ reference, revision }: OfficeOrder): Promise<void> {
    if (reissuing.isPending.value) return
    try {
      await reissuing.mutateAsync({ reference, revision })
    } catch {
      // Said in the bar; its cause is logged where it is sent.
    }
  }

  return {
    method,
    correct,
    correctingBusy: correcting.isPending,
    correctFailed: correcting.isError,
    reissue,
    reissuing: reissuing.isPending,
    reissueFailed: reissuing.isError,
  }
}
