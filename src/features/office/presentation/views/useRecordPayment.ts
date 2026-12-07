import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { RefusedError } from '@core/orderInput'
import type { IsoDate } from '@core/ordering'
import { UNDO_MS } from '@core/orderStatus'

import { useFormat } from '@/shared/format'
import { useOwedInvoicesQuery, useRecordPayment as useRecordPaymentChange, useStatementQuery, useStatementsQuery } from '../../data/queries'
import type { PaymentMethod } from '../../model/payments'
import { useNoticeStore } from '../../state/notice'

/**
 * Recording a payment from a screen, through the same use case an agent calls: the client's owed
 * invoices are read when the sheet opens, the save carries one request id per opening (a second press
 * records nothing new), and "Payment recorded" follows with Undo for the usual time. Started from the
 * Payments screen, it offers the client's sent statements, the latest chosen, and ticks the invoices
 * of the one chosen (payments-spec.md, section 9).
 */
export function useRecordPayment() {
  const { t } = useI18n()
  const format = useFormat()
  const notice = useNoticeStore()
  const client = ref<{ id: string; name: string; statementId?: string }>()
  const owed = useOwedInvoicesQuery(computed(() => client.value?.id))
  /** Whether the person chooses the statement in the sheet, and whether they have. */
  const offering = ref(false)
  const chosenByPerson = ref(false)
  const sent = useStatementsQuery(computed(() => (client.value && offering.value ? { clientId: client.value.id, status: 'sent' as const } : undefined)))
  const statements = computed(() =>
    offering.value ? [...(sent.data.value ?? [])].sort((a, b) => b.asOf.localeCompare(a.asOf) || b.number - a.number).map(({ id, number, asOf }) => ({ id, number, asOf })) : [],
  )
  const chosen = useStatementQuery(computed(() => (offering.value ? (client.value?.statementId ?? '') : '')))
  const statementInvoices = computed(() => (offering.value && chosen.data.value?.id === client.value?.statementId ? chosen.data.value?.sections.flatMap((section) => section.lines.map((line) => line.invoiceId)) : undefined))
  // The latest sent statement comes chosen, until the person picks.
  watch(statements, (listed) => {
    const first = listed[0]
    if (client.value && !chosenByPerson.value && !client.value.statementId && first) client.value = { ...client.value, statementId: first.id }
  })

  function choose(statementId: string | undefined) {
    if (!client.value) return
    chosenByPerson.value = true
    const { id, name } = client.value
    client.value = { id, name, ...(statementId ? { statementId } : {}) }
  }
  const change = useRecordPaymentChange()
  const failed = ref<string>()
  let requestId = crypto.randomUUID()

  /**
   * Readies the sheet for a client, or for one of its statements, or (offer) for the statement the
   * person chooses; the sheet itself is opened by the screen.
   */
  function start(clientId: string, clientName: string, statementId?: string, offer = false) {
    offering.value = offer
    chosenByPerson.value = false
    client.value = { id: clientId, name: clientName, ...(statementId ? { statementId } : {}) }
    failed.value = undefined
    requestId = crypto.randomUUID()
  }

  /** Gives whether it was recorded, so the screen closes its sheet. */
  async function save(payment: { amountCents: number; receivedOn: IsoDate; method: PaymentMethod; reference?: string; invoiceIds: string[] }): Promise<boolean> {
    const asked = client.value
    if (!asked) return false
    failed.value = undefined
    try {
      const { paymentId } = await change.mutateAsync({ clientId: asked.id, requestId, ...(asked.statementId ? { statementId: asked.statementId } : {}), ...payment })
      requestId = crypto.randomUUID()
      notice.show({
        kind: 'paid',
        references: [],
        paymentId,
        label: `${format.money(payment.amountCents)}${t('order.summary.separator')}${asked.name}`,
        until: new Date(Date.now() + UNDO_MS).toISOString(),
      })
      return true
    } catch (error) {
      failed.value = problemOf(error)
      return false
    }
  }

  function problemOf(error: unknown): string {
    if (!(error instanceof RefusedError)) return t('office.payment.failed')
    if (error.refusal === 'not_allowed') return t('common.notAllowed')
    if (error.refusal === 'stale') return t('office.payment.stale')
    return t('office.payment.refused')
  }

  return {
    client,
    owed: computed(() => owed.data.value),
    loading: computed(() => owed.isPending.value && client.value !== undefined),
    busy: change.isPending,
    failed: computed(() => failed.value ?? (owed.isError.value ? t('office.payment.owedFailed') : undefined)),
    statements,
    statementId: computed(() => client.value?.statementId),
    statementInvoices,
    choose,
    start,
    save,
  }
}
