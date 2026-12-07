import { computed, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'

import { parseMoney } from '@core/money'
import { statementNumber } from '@core/statements'

import { useFormat } from '@/shared/format'
import { usePaymentsQuery } from '../../data/queries'
import type { AgingReport, PaymentRecord, StatementRecord } from '../../model/payments'
import type { FoundMoney } from '../components/statements/PaymentsFindDrawer.vue'
import { stageOf, useStatementStage } from '../components/statements/statementWords'

type Read<T> = { data: Ref<T | undefined> }

/**
 * The Payments screen's search: clients, statements and payments it has read that match the words
 * (a name, a statement or invoice number, a check number, an amount), and older payments by their
 * exact check number, read from the server.
 */
export function usePaymentsFind(
  words: Ref<string>,
  { aging, statements, payments }: { aging: Read<AgingReport>; statements: Read<StatementRecord[]>; payments: Read<PaymentRecord[]> },
  { clientLink, statementLink, paymentLink }: Record<'clientLink' | 'statementLink' | 'paymentLink', (id: string) => RouteLocationRaw>,
) {
  const { t } = useI18n()
  const format = useFormat()
  const stage = useStatementStage()
  const typed = computed(() => words.value.trim().toLocaleLowerCase())
  const byReference = usePaymentsQuery(computed(() => (typed.value.length >= 2 ? { reference: words.value.trim(), limit: 20 } : undefined)))
  const typedCents = computed(() => {
    try {
      return parseMoney(typed.value.replace('$', ''))
    } catch {
      return undefined
    }
  })
  const found = computed<FoundMoney[]>(() => {
    const q = typed.value
    if (!q) return []
    const has = (text: string | undefined) => text?.toLocaleLowerCase().includes(q) ?? false
    const sep = t('order.summary.separator')
    const clients = (aging.data.value?.clients ?? [])
      .filter((row) => has(row.clientName))
      .map((row) => ({ key: `c-${row.clientId}`, title: row.clientName, detail: t('office.clientMoney.owes', { amount: format.money(row.owedCents) }), to: clientLink(row.clientId) }))
    const sheets = (statements.data.value ?? [])
      .filter((statement) => has(statementNumber(statement.number)) || has(String(statement.number)) || has(statement.clientName) || statement.totals.dueCents === typedCents.value)
      .map((statement) => ({
        key: `s-${statement.id}`,
        title: `${statementNumber(statement.number)}${sep}${statement.clientName}`,
        detail: stage.word(stageOf(statement)),
        amount: format.money(statement.totals.dueCents),
        to: statementLink(statement.id),
      }))
    const seen = new Set<string>()
    const paid = [...(byReference.data.value ?? []), ...(payments.data.value ?? [])]
      .filter((payment) => !seen.has(payment.id) && seen.add(payment.id))
      .filter((payment) => has(payment.reference) || has(payment.clientName) || payment.amountCents === typedCents.value || payment.applications.some((each) => each.invoiceNumber === q))
      .map((payment) => ({
        key: `p-${payment.id}`,
        title: payment.clientName,
        detail: [payment.reference, format.dayOfMonth(payment.receivedOn)].filter(Boolean).join(sep),
        amount: format.money(payment.amountCents),
        to: paymentLink(payment.id),
      }))
    return [...clients, ...sheets, ...paid]
  })
  return { found, byReference }
}
