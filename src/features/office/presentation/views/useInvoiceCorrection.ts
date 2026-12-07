import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CorrectionMethod } from '@core/order'
import { useCorrectInvoice, useOfficeSessionQuery } from '../../data/queries'
import type { OfficeOrder, ReasonPick } from '../../model'

/**
 * Correcting an issued invoice as the order screens need it: the business's method (or "ask"), and
 * sending the order back to be invoiced, saying whether it worked. The order is then invoiced again as
 * any order is. Shared by the phone's order and the desk.
 */
export function useInvoiceCorrection() {
  const session = useOfficeSessionQuery()
  const correcting = useCorrectInvoice()
  const { t } = useI18n()

  const method = computed(() => session.data.value?.correctionMethod ?? 'void_and_replace')

  /** The button's words under the business's method ("Void invoice 56"); without a number, as a placeholder. */
  function label(number?: string): string {
    const said = { number: number ?? '' }
    const words = method.value === 'revise' ? t('office.correction.openRevise', said) : method.value === 'ask' ? t('office.correction.openAsk', said) : t('office.correction.openVoid', said)
    return words.trim()
  }

  /**
   * Resolves to whether it worked; a failure is said in the sheet. The person stays on the order.
   * `cancel`: voided and canceled in one step.
   */
  async function correct({ reference, revision }: OfficeOrder, pick: ReasonPick, chosen: CorrectionMethod, cancel = false): Promise<boolean> {
    if (correcting.isPending.value) return false
    try {
      await correcting.mutateAsync({ reference, revision, pick, ...(method.value === 'ask' ? { method: chosen } : {}), ...(cancel ? { cancel } : {}) })
      return true
    } catch {
      return false
    }
  }

  return { method, label, correct, correctingBusy: correcting.isPending, correctFailed: correcting.isError }
}
