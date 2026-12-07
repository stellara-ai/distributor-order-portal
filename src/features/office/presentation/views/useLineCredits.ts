import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/shared/format'
import { useCreditMemosQuery } from '../../data/queries'
import type { OfficeOrder } from '../../model'

/**
 * What credit memos in force took off each of an order's lines, by the line's id (its product, or
 * its request): "8 credited · CM-1". Read only once its invoice has a memo, and only for whoever
 * keeps payments; shared with the memo list under Payment, which reads the same.
 */
export function useLineCredits(order: Ref<OfficeOrder | undefined>, mayPay: Ref<boolean>) {
  const { t } = useI18n()
  const format = useFormat()
  const invoiceId = computed(() => {
    const payment = order.value?.payment
    return mayPay.value && payment && (payment.creditedCents ?? 0) > 0 ? payment.invoiceId : undefined
  })
  const memos = useCreditMemosQuery(invoiceId)
  return computed<Record<string, string>>(() => {
    const read = memos.data.value
    if (!invoiceId.value || read?.invoiceId !== invoiceId.value) return {}
    const said: Record<string, string[]> = {}
    for (const memo of read.memos.filter((item) => item.status === 'issued')) {
      for (const line of memo.lines) {
        if (!line.lineOf) continue
        const what = line.reason === 'price'
          ? t('office.credit.lineCreditedPrice', { amount: format.money(line.amountCents), number: memo.number })
          : t('office.credit.lineCredited', { quantity: format.quantity(line.quantity), number: memo.number })
        ;(said[line.lineOf] ??= []).push(what)
      }
    }
    return Object.fromEntries(Object.entries(said).map(([id, words]) => [id, words.join(t('order.summary.separator'))]))
  })
}
