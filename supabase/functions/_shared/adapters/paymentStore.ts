/**
 * Payments in Supabase. Read with the person's own rights (the office reads, through row-level
 * security); saved with the server's key, always for that person, whose permission the database
 * checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { paymentSettingsOf, todayIn } from '../core/payments.ts'
import type { PaymentStore } from '../use-cases/payments.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const page = 1000
const officeRows = z.array(
  z.object({
    business_id: z.string(),
    businesses: z.object({
      time_zone: z.string(),
      business_settings: z.union([z.object({ payments: z.unknown() }), z.array(z.object({ payments: z.unknown() })).transform((rows) => rows[0] ?? null)]).nullable(),
    }),
  }),
)
const owedRows = z.array(z.object({ id: z.string(), date: z.string(), number: z.string(), owed_cents: z.number(), client_id: z.string() }))
const creditRows = z.array(z.object({ id: z.string(), received_on: z.string(), credit_cents: z.number() }))
const recordedAnswer = z.object({ payment: z.string(), credit_cents: z.number() })
const openingAnswer = z.object({ payments: z.number(), cents: z.number() })

export function createPaymentStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): PaymentStore {
  /** The person's first office, as the screens open it. */
  async function office() {
    const result = await asPerson
      .from('memberships')
      .select('business_id, businesses (time_zone, business_settings (payments))')
      .eq('user_id', userId)
      .is('client_id', null)
      .is('removed_at', null)
      .order('created_at')
      .limit(1)
    const [place] = rowsOf('the office', officeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place
  }
  const person = async () => ({ p_user: userId, p_via: via, p_business: (await office()).business_id })
  const owedOf = (row: z.infer<typeof owedRows>[number]) => ({ id: row.id, date: row.date, number: row.number, owedCents: row.owed_cents })

  return {
    async business() {
      const place = await office()
      const may = rowsOf('the permission', z.boolean(), await asPerson.rpc('may_manage_payments', { p_business: place.business_id }))
      return { today: todayIn(place.businesses.time_zone, new Date()), settings: paymentSettingsOf(place.businesses.business_settings?.payments), mayManage: may }
    },
    async owed(clientId) {
      const { business_id: businessId } = await office()
      const known = rowsOf('the client', z.object({ id: z.string() }).nullable(), await asPerson.from('clients').select('id').eq('id', clientId).eq('business_id', businessId).maybeSingle())
      if (!known) return undefined
      const result = await asPerson.from('invoice_balances').select('id, date, number, owed_cents, client_id').eq('client_id', clientId).gt('owed_cents', 0).order('date').limit(page)
      return rowsOf('what the client owes', owedRows, result).map(owedOf)
    },
    async credits(clientId) {
      const result = await asPerson.from('payment_balances').select('id, received_on, credit_cents').eq('client_id', clientId).gt('credit_cents', 0)
      return rowsOf('the client’s credit', creditRows, result).map((row) => ({ paymentId: row.id, receivedOn: row.received_on, creditCents: row.credit_cents }))
    },
    async recorded(requestId) {
      const { business_id: businessId } = await office()
      const found = rowsOf('the payment', z.object({ id: z.string() }).nullable(), await asPerson.from('payments').select('id').eq('business_id', businessId).eq('request_id', requestId).maybeSingle())
      if (!found) return undefined
      const [balance] = rowsOf('the payment', creditRows, await asPerson.from('payment_balances').select('id, received_on, credit_cents').eq('id', found.id))
      return { paymentId: found.id, creditCents: balance?.credit_cents ?? 0 }
    },
    async record(payment, applications) {
      const answer = savedBy(
        'Recording the payment',
        await asServer.rpc('record_payment', {
          ...(await person()),
          p_client: payment.clientId,
          p_received_on: payment.receivedOn,
          p_amount: payment.amountCents,
          p_method: payment.method,
          p_reference: payment.reference ?? null,
          p_note: payment.note ?? null,
          p_statement: payment.statementId ?? null,
          p_applications: applications.map((application) => ({ invoice: application.invoiceId, amount: application.amountCents })),
          p_request: payment.requestId,
        }),
      )
      const { payment: paymentId, credit_cents: creditCents } = recordedAnswer.parse(answer)
      return { paymentId, creditCents }
    },
    async appliedBy(requestId) {
      const { business_id: businessId } = await office()
      const result = await asPerson.from('payment_applications').select('amount_cents').eq('business_id', businessId).eq('request_id', requestId)
      const rows = rowsOf('the applications', z.array(z.object({ amount_cents: z.number() })), result)
      return rows.length > 0 ? rows.reduce((total, row) => total + row.amount_cents, 0) : undefined
    },
    async apply(clientId, rows, requestId) {
      const answer = savedBy(
        'Applying credit',
        await asServer.rpc('apply_payment', {
          ...(await person()),
          p_client: clientId,
          p_applications: rows.map((row) => ({ payment: row.paymentId, invoice: row.invoiceId, amount: row.amountCents })),
          p_request: requestId,
        }),
      )
      return z.number().parse(answer)
    },
    async reverse(paymentId, kind, reason) {
      const answer = savedBy('Reversing the payment', await asServer.rpc('reverse_payment', { ...(await person()), p_payment: paymentId, p_kind: kind, p_reason: reason }))
      return z.number().parse(answer)
    },
    async invoicesBefore(asOf) {
      const { business_id: businessId } = await office()
      const found: z.infer<typeof owedRows> = []
      for (let from = 0; ; from += page) {
        const result = await asPerson
          .from('invoice_balances')
          .select('id, date, number, owed_cents, client_id')
          .eq('business_id', businessId)
          .lt('date', asOf)
          .order('id')
          .range(from, from + page - 1)
        const rows = rowsOf('the invoices before the day', owedRows, result)
        found.push(...rows)
        if (rows.length < page) break
      }
      return found.map((row) => ({ ...owedOf(row), clientId: row.client_id }))
    },
    async setOpeningBalance(asOf, invoiceIds, requestId) {
      const answer = savedBy('Setting the opening balance', await asServer.rpc('set_opening_balance', { ...(await person()), p_as_of: asOf, p_invoices: invoiceIds, p_request: requestId }))
      return openingAnswer.parse(answer)
    },
  }
}
