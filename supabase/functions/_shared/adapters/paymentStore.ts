/**
 * Payments in Supabase. Read with the person's own rights (the office reads, through row-level
 * security); saved with the server's key, always for that person, whose permission the database
 * checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { type Balance, type BillingContact, isTerms, type OwedInvoiceLine, type PaymentRecord, paymentSettingsOf, todayIn } from '../core/payments.ts'
import type { PaymentStore } from '../use-cases/payments.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const page = 1000
const settingsRow = z.object({ payments: z.unknown(), opening_balance: z.unknown() })
/** The opening balance as the business keeps it once set. */
const openingKept = z.object({ as_of: z.string(), at: z.string(), payments: z.number(), cents: z.number() })
const officeRows = z.array(
  z.object({
    business_id: z.string(),
    businesses: z.object({
      time_zone: z.string(),
      business_settings: z.union([settingsRow, z.array(settingsRow).transform((rows) => rows[0] ?? null)]).nullable(),
    }),
  }),
)
const owedRows = z.array(z.object({ id: z.string(), date: z.string(), number: z.string(), owed_cents: z.number(), client_id: z.string() }))
const creditRows = z.array(z.object({ id: z.string(), received_on: z.string(), credit_cents: z.number() }))
const recordedAnswer = z.object({ payment: z.string(), credit_cents: z.number() })
const openingAnswer = z.object({ payments: z.number(), cents: z.number() })
const lineRows = z.array(
  z.object({
    id: z.string(),
    number: z.string(),
    date: z.string(),
    due_on: z.string(),
    client_id: z.string(),
    location_id: z.string(),
    total_cents: z.number(),
    paid_cents: z.number(),
    owed_cents: z.number(),
    days_overdue: z.number(),
    status: z.enum(['unpaid', 'partly_paid', 'paid']),
  }),
)
const paymentRows = z.array(
  z.object({
    id: z.string(),
    client_id: z.string(),
    received_on: z.string(),
    amount_cents: z.number(),
    method: z.enum(['check', 'bank_transfer', 'zelle', 'cash', 'card', 'other', 'opening_balance']),
    reference: z.string().nullable(),
    note: z.string().nullable(),
    statement_id: z.string().nullable(),
    recorded_by: z.string().nullable(),
    recorded_at: z.string(),
    reversed: z.boolean(),
    reversed_kind: z.string().nullable(),
    reversed_reason: z.string().nullable(),
    reversed_at: z.string().nullable(),
    credit_cents: z.number(),
  }),
)
const applicationRows = z.array(z.object({ id: z.string(), payment_id: z.string(), invoice_id: z.string(), applied_cents: z.number(), amount_cents: z.number(), applied_at: z.string() }))
const named = z.array(z.object({ id: z.string(), name: z.string() }))
const balanceColumns = 'client_id, location_id, owed_cents, overdue_cents, credit_cents, current_cents, overdue_1_30_cents, overdue_31_60_cents, overdue_61_90_cents, overdue_90_plus_cents'
const balanceRows = z.array(
  z.object({
    client_id: z.string(),
    location_id: z.string().nullable(),
    owed_cents: z.number(),
    overdue_cents: z.number(),
    credit_cents: z.number().nullable(),
    current_cents: z.number(),
    overdue_1_30_cents: z.number(),
    overdue_31_60_cents: z.number(),
    overdue_61_90_cents: z.number(),
    overdue_90_plus_cents: z.number(),
  }),
)
const balanceOf = (row: z.infer<typeof balanceRows>[number] | undefined): Balance => ({
  owedCents: row?.owed_cents ?? 0,
  overdueCents: row?.overdue_cents ?? 0,
  currentCents: row?.current_cents ?? 0,
  overdue1to30Cents: row?.overdue_1_30_cents ?? 0,
  overdue31to60Cents: row?.overdue_31_60_cents ?? 0,
  overdue61to90Cents: row?.overdue_61_90_cents ?? 0,
  overdue90PlusCents: row?.overdue_90_plus_cents ?? 0,
})
const contactRows = z.array(z.object({ id: z.string(), name: z.string().nullable(), email: z.string(), receives_statements: z.boolean(), receives_receipts: z.boolean() }))
const savedContacts = z.array(z.object({ id: z.string(), name: z.string().nullable(), email: z.string(), receivesStatements: z.boolean(), receivesReceipts: z.boolean() }))
const contactOf = (row: { id: string; name: string | null; email: string; receivesStatements: boolean; receivesReceipts: boolean }): BillingContact => ({
  id: row.id,
  ...(row.name ? { name: row.name } : {}),
  email: row.email,
  receivesStatements: row.receivesStatements,
  receivesReceipts: row.receivesReceipts,
})
const numbered = z.array(z.object({ id: z.string(), number: z.string() }))

export function createPaymentStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): PaymentStore {
  /** The person's first office, as the screens open it. */
  async function office() {
    const result = await asPerson
      .from('memberships')
      .select('business_id, businesses (time_zone, business_settings (payments, opening_balance))')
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
  /** The business's clients' and locations' names, by id. */
  async function namesOf(businessId: string) {
    const [clients, locations] = await Promise.all([
      asPerson.from('clients').select('id, name').eq('business_id', businessId).then((result) => rowsOf('the clients', named, result)),
      asPerson.from('locations').select('id, name').eq('business_id', businessId).then((result) => rowsOf('the locations', named, result)),
    ])
    return { clients: new Map(clients.map((row) => [row.id, row.name])), locations: new Map(locations.map((row) => [row.id, row.name])) }
  }
  const owedOf = (row: z.infer<typeof owedRows>[number]) => ({ id: row.id, date: row.date, number: row.number, owedCents: row.owed_cents })

  return {
    async clientBalance(clientId) {
      const place = await office()
      const client = rowsOf('the client', z.object({ id: z.string(), name: z.string() }).nullable(), await asPerson.from('clients').select('id, name').eq('id', clientId).eq('business_id', place.business_id).maybeSingle())
      if (!client) return undefined
      const [rows, locations, own, contacts] = await Promise.all([
        asPerson.from('client_balances').select(balanceColumns).eq('client_id', clientId).then((result) => rowsOf('the client’s balance', balanceRows, result)),
        asPerson.from('locations').select('id, name').eq('client_id', clientId).order('name').then((result) => rowsOf('the locations', named, result)),
        asPerson.from('client_settings').select('payments').eq('client_id', clientId).maybeSingle().then((result) => rowsOf('the client’s terms', z.object({ payments: z.record(z.string(), z.unknown()) }).nullable(), result)),
        asPerson.from('client_billing_contacts').select('id, name, email, receives_statements, receives_receipts').eq('client_id', clientId).eq('active', true).order('created_at').then((result) => rowsOf('the billing contacts', contactRows, result)),
      ])
      const whole = rows.find((row) => row.location_id === null)
      const ownTerms = own?.payments.terms
      return {
        clientId: client.id,
        clientName: client.name,
        ...balanceOf(whole),
        creditCents: whole?.credit_cents ?? 0,
        terms: isTerms(ownTerms) ? { days: ownTerms, own: true } : { days: paymentSettingsOf(place.businesses.business_settings?.payments).terms, own: false },
        locations: locations.map((location) => ({ locationId: location.id, locationName: location.name, ...balanceOf(rows.find((row) => row.location_id === location.id)) })),
        billingContacts: contacts.map((row) => contactOf({ ...row, receivesStatements: row.receives_statements, receivesReceipts: row.receives_receipts })),
      }
    },
    async agingRows() {
      const { business_id: businessId } = await office()
      const [rows, names] = await Promise.all([
        asPerson.from('client_balances').select(balanceColumns).eq('business_id', businessId).is('location_id', null).then((result) => rowsOf('the balances', balanceRows, result)),
        namesOf(businessId),
      ])
      return rows
        .filter((row) => row.owed_cents > 0 || (row.credit_cents ?? 0) > 0)
        .map((row) => ({ clientId: row.client_id, clientName: names.clients.get(row.client_id) ?? '', creditCents: row.credit_cents ?? 0, ...balanceOf(row) }))
    },
    async saveBillingContacts(clientId, contacts) {
      const answer = savedBy('Saving the billing contacts', await asServer.rpc('save_billing_contacts', { ...(await person()), p_client: clientId, p_contacts: contacts }))
      return savedContacts.parse(answer).map(contactOf)
    },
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
    async openingBalance() {
      const kept = (await office()).businesses.business_settings?.opening_balance
      if (kept === null || kept === undefined) return undefined
      const set = openingKept.parse(kept)
      return { asOf: set.as_of, at: set.at, payments: set.payments, cents: set.cents }
    },
    async clientNames() {
      const { business_id: businessId } = await office()
      const rows = rowsOf('the clients', z.array(z.object({ id: z.string(), name: z.string() })), await asPerson.from('clients').select('id, name').eq('business_id', businessId))
      return new Map(rows.map((row) => [row.id, row.name]))
    },
    async owedLines(filter) {
      const { business_id: businessId } = await office()
      let query = asPerson
        .from('invoice_balances')
        .select('id, number, date, due_on, client_id, location_id, total_cents, paid_cents, owed_cents, days_overdue, status')
        .eq('business_id', businessId)
        .gt('owed_cents', 0)
      if (filter.clientId) query = query.eq('client_id', filter.clientId)
      if (filter.locationId) query = query.eq('location_id', filter.locationId)
      if (filter.overdueOnly) query = query.gt('days_overdue', 0)
      const rows = rowsOf('what is owed', lineRows, await query.order('date').order('number').limit(page))
      const names = await namesOf(businessId)
      return rows.map(
        (row): OwedInvoiceLine => ({
          id: row.id,
          number: row.number,
          date: row.date,
          dueOn: row.due_on,
          clientId: row.client_id,
          clientName: names.clients.get(row.client_id) ?? '',
          locationId: row.location_id,
          locationName: names.locations.get(row.location_id) ?? '',
          totalCents: row.total_cents,
          paidCents: row.paid_cents,
          owedCents: row.owed_cents,
          daysOverdue: row.days_overdue,
          status: row.status,
        }),
      )
    },
    async creditOf(clientId) {
      const result = await asPerson.from('payment_balances').select('credit_cents').eq('client_id', clientId).gt('credit_cents', 0)
      return rowsOf('the client’s credit', z.array(z.object({ credit_cents: z.number() })), result).reduce((total, row) => total + row.credit_cents, 0)
    },
    async findPayments(filter) {
      const { business_id: businessId } = await office()
      let query = asPerson
        .from('payment_balances')
        .select('id, client_id, received_on, amount_cents, method, reference, note, statement_id, recorded_by, recorded_at, reversed, reversed_kind, reversed_reason, reversed_at, credit_cents')
        .eq('business_id', businessId)
      if (filter.paymentId) query = query.eq('id', filter.paymentId)
      if (filter.clientId) query = query.eq('client_id', filter.clientId)
      if (filter.reference) query = query.ilike('reference', filter.reference.replace(/[\\%_]/g, (character) => `\\${character}`))
      if (filter.invoiceId) {
        const on = rowsOf('the invoice’s payments', z.array(z.object({ payment_id: z.string() })), await asPerson.from('payment_applications').select('payment_id').eq('invoice_id', filter.invoiceId))
        query = query.in('id', [...new Set(on.map((row) => row.payment_id))])
      }
      const rows = rowsOf('the payments', paymentRows, await query.order('received_on', { ascending: false }).order('recorded_at', { ascending: false }).limit(filter.limit ?? 50))
      if (rows.length === 0) return []
      const applications = rowsOf('the applications', applicationRows, await asPerson.from('live_payment_applications').select('id, payment_id, invoice_id, applied_cents, amount_cents, applied_at').in('payment_id', rows.map((row) => row.id)).order('applied_at'))
      const invoiceIds = [...new Set(applications.map((row) => row.invoice_id))]
      const memberIds = [...new Set(rows.flatMap((row) => (row.recorded_by ? [row.recorded_by] : [])))]
      const [invoices, members, names] = await Promise.all([
        invoiceIds.length > 0 ? asPerson.from('invoices').select('id, number').in('id', invoiceIds).then((result) => rowsOf('the invoice numbers', numbered, result)) : [],
        memberIds.length > 0 ? asPerson.from('memberships').select('id, name').in('id', memberIds).then((result) => rowsOf('who recorded them', named, result)) : [],
        namesOf(businessId),
      ])
      const numberOf = new Map(invoices.map((row) => [row.id, row.number]))
      const nameOf = new Map(members.map((row) => [row.id, row.name]))
      return rows.map((row): PaymentRecord => {
        const by = row.recorded_by ? nameOf.get(row.recorded_by) : undefined
        return {
          id: row.id,
          clientId: row.client_id,
          clientName: names.clients.get(row.client_id) ?? '',
          receivedOn: row.received_on,
          amountCents: row.amount_cents,
          method: row.method,
          ...(row.reference ? { reference: row.reference } : {}),
          ...(row.note ? { note: row.note } : {}),
          ...(row.statement_id ? { statementId: row.statement_id } : {}),
          ...(by ? { recordedBy: by } : {}),
          recordedAt: row.recorded_at,
          ...(row.reversed ? { reversed: { kind: row.reversed_kind ?? '', reason: row.reversed_reason ?? '', at: row.reversed_at ?? '' } } : {}),
          creditCents: row.credit_cents,
          applications: applications
            .filter((application) => application.payment_id === row.id)
            .map((application) => ({
              id: application.id,
              invoiceId: application.invoice_id,
              invoiceNumber: numberOf.get(application.invoice_id) ?? '',
              // The view names the first amount applied_cents and what still counts amount_cents.
              appliedCents: application.amount_cents,
              amountCents: application.applied_cents,
            })),
        }
      })
    },
    async reverseApplication(applicationId, reason) {
      const answer = savedBy('Moving the payment', await asServer.rpc('reverse_application', { ...(await person()), p_application: applicationId, p_reason: reason }))
      return z.number().parse(answer)
    },
    async setOpeningBalance(asOf, invoiceIds, requestId) {
      const answer = savedBy('Setting the opening balance', await asServer.rpc('set_opening_balance', { ...(await person()), p_as_of: asOf, p_invoices: invoiceIds, p_request: requestId }))
      return openingAnswer.parse(answer)
    },
  }
}
