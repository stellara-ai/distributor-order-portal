import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { CreditLineInput } from '@core/creditMemos'
import { RefusedError } from '@core/orderInput'

import { useCreditMemosQuery, useIssueCreditMemo, useVoidCreditMemo } from '../../data/queries'

/**
 * A credit memo from a screen, through the same use cases an agent calls: the invoice's lines and
 * memos are read when the sheet opens, the issue carries one request id per opening (a second press
 * issues nothing new), and Void asks why. The screen opens and closes the sheets.
 */
export function useCreditMemo() {
  const { t } = useI18n()
  const invoiceId = ref<string>()
  const invoice = useCreditMemosQuery(invoiceId)
  const issue = useIssueCreditMemo()
  const voiding = useVoidCreditMemo()
  const failed = ref<string>()
  const voidFailed = ref<string>()
  let requestId = crypto.randomUUID()

  /** Readies the sheet for an invoice; read again each time, so it shows what memos took before. */
  function start(id: string) {
    invoiceId.value = id
    failed.value = undefined
    requestId = crypto.randomUUID()
    void invoice.refetch()
  }

  /** Gives the memo issued, so the screen closes its sheet and says what it did. */
  async function save(asked: { lines: CreditLineInput[]; memo: string }) {
    const id = invoiceId.value
    if (!id) return undefined
    failed.value = undefined
    try {
      const issued = await issue.mutateAsync({ invoiceId: id, lines: asked.lines, ...(asked.memo ? { memo: asked.memo } : {}), requestId })
      requestId = crypto.randomUUID()
      return issued
    } catch (error) {
      failed.value = problemOf(error)
      return undefined
    }
  }

  async function voidIt(memoId: string, reason: string): Promise<boolean> {
    voidFailed.value = undefined
    try {
      await voiding.mutateAsync({ memoId, reason })
      return true
    } catch (error) {
      voidFailed.value = problemOf(error)
      return false
    }
  }

  function problemOf(error: unknown): string {
    if (!(error instanceof RefusedError)) return t('office.credit.failed')
    if (error.refusal === 'not_allowed') return t('common.notAllowed')
    if (error.refusal === 'closed') return t('office.credit.notDelivered')
    if (error.refusal === 'stale') return t('office.credit.stale')
    return t('office.credit.refused')
  }

  return {
    invoiceId,
    invoice: computed(() => invoice.data.value),
    loading: computed(() => invoiceId.value !== undefined && invoice.isPending.value),
    busy: issue.isPending,
    voidBusy: voiding.isPending,
    failed: computed(() => failed.value ?? (invoice.isError.value ? t('office.credit.readFailed') : undefined)),
    voidFailed: computed(() => voidFailed.value),
    start,
    save,
    voidIt,
  }
}
