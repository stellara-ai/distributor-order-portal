/**
 * Statements in Supabase. The office reads with its own rights (row-level security) and asks the
 * database to prepare, drop and send, always as that person; the desk (the server's key) builds the
 * files into the private `statements` bucket, sends, and tells the office.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { drawInvoice } from '../core/invoicePdf.ts'
import { RefusedError } from '../core/orderInput.ts'
import { isTerms, paymentMethods, paymentSettingsOf, statementAttachments } from '../core/payments.ts'
import { creditNoticeKinds } from '../core/creditMemoEmail.ts'
import { creditReasons } from '../core/creditMemos.ts'
import { receiptKinds } from '../core/receiptEmail.ts'
import type { StatementDocument } from '../core/statementPdf.ts'
import {
  type StatementCredit,
  type StatementDetail,
  statementFileName,
  type StatementLine,
  statementLinkSeconds,
  type StatementRecord,
  statementSections,
  type StatementStatus,
  statementTotals,
} from '../core/statements.ts'
import type { Language } from '../core/statementEmail.ts'
import { appLink } from '../core/appLink.ts'
import type { ClaimedSend, OfficeStatementStore, SettledRound, StatementDesk, StatementMessage } from '../use-cases/statements.ts'
import { loadAppHost } from './messagingStore.ts'
import { rowsOf, savedBy } from './orderTables.ts'
import { createWorkerStore } from './workerStore.ts'

const BUCKET = 'statements'
/** Long enough for the email provider to fetch the attachment. */
const ATTACH_SECONDS = 15 * 60
/** The office opens a file from the statement's page. */
const OFFICE_LINK_SECONDS = 60 * 60

const statementColumns = 'id, business_id, client_id, location_id, number, as_of, status, total_cents, credit_cents, language, prepared_by, prepared_via, prepared_at, sent_at, sent_to, pdf_path, sheet_path, send_result, files_error, cancel_reason'
const statementRow = z.object({
  id: z.string(),
  business_id: z.string(),
  client_id: z.string(),
  location_id: z.string().nullable(),
  number: z.number(),
  as_of: z.string(),
  status: z.enum(['draft', 'sent', 'canceled']),
  total_cents: z.number(),
  credit_cents: z.number(),
  language: z.enum(['en', 'es']),
  prepared_by: z.string().nullable(),
  prepared_via: z.string(),
  prepared_at: z.string(),
  sent_at: z.string().nullable(),
  sent_to: z.array(z.string()),
  pdf_path: z.string().nullable(),
  sheet_path: z.string().nullable(),
  send_result: z.object({ failed: z.array(z.string()).nullable().optional() }).passthrough().nullable(),
  files_error: z.string().nullable(),
  cancel_reason: z.string().nullable(),
})
type Row = z.infer<typeof statementRow>
const named = z.array(z.object({ id: z.string(), name: z.string() }))
const frozenRows = z.array(z.object({ invoice_id: z.string(), location_id: z.string(), owed_cents: z.number(), revision: z.number() }))
const invoiceRows = z.array(z.object({ id: z.string(), number: z.string(), date: z.string(), due_on: z.string(), total_cents: z.number() }))
const memoRows = z.array(
  z.object({
    invoice_id: z.string(),
    number: z.string(),
    total_cents: z.number(),
    created_at: z.string(),
    voided_at: z.string().nullable(),
    credit_memo_items: z.array(z.object({ reason: z.enum(creditReasons) })),
  }),
)
const sendRows = z.array(z.object({ id: z.string(), statement_id: z.string(), business_id: z.string(), email: z.string(), round: z.number(), status: z.enum(['waiting', 'sending', 'sent', 'failed']), created_at: z.string(), sent_at: z.string().nullable(), copy: z.boolean() }))
const receiptFacts = z
  .object({
    businessId: z.string(),
    kind: z.enum(receiptKinds),
    language: z.enum(['en', 'es']),
    business: z.string(),
    client: z.string(),
    receivedOn: z.string(),
    amountCents: z.number(),
    method: z.enum(paymentMethods),
    reference: z.string().nullable(),
    invoices: z.array(z.string()),
    creditCents: z.number(),
    owedCents: z.number(),
    reversal: z.enum(['bounced', 'mistake']).nullable(),
  })
  .transform(({ reference, reversal, ...facts }) => ({ ...facts, ...(reference ? { reference } : {}), ...(reversal ? { reversal } : {}) }))
const creditNoticeFacts = z
  .object({
    businessId: z.string(),
    kind: z.enum(creditNoticeKinds),
    language: z.enum(['en', 'es']),
    business: z.string(),
    client: z.string(),
    location: z.string(),
    number: z.string(),
    issuedOn: z.string(),
    invoice: z.string(),
    invoiceDate: z.string(),
    totalCents: z.number(),
    memo: z.string().nullable(),
    voidReason: z.string().nullable(),
    lines: z.array(z.object({ description: z.string(), unit: z.string(), quantity: z.number(), reason: z.enum(creditReasons), amountCents: z.number() })),
    invoiceOwedCents: z.number(),
    creditCents: z.number(),
  })
  .transform(({ memo, voidReason, ...facts }) => ({ ...facts, ...(memo ? { memo } : {}), ...(voidReason ? { voidReason } : {}) }))
const settledAnswer = z.object({ statement: z.string(), business: z.string(), round: z.number(), sent: z.boolean(), via: z.string(), request: z.string() }).nullable()

const dayNumber = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 86_400_000

/** Reads that work the same with either key: the frozen lines, as the summary shows them. */
async function linesOf(db: SupabaseClient, row: Row): Promise<StatementLine[]> {
  const frozen = rowsOf('the statement’s invoices', frozenRows, await db.from('statement_invoices').select('invoice_id, location_id, owed_cents, revision').eq('statement_id', row.id))
  if (frozen.length === 0) return []
  const ids = frozen.map((line) => line.invoice_id)
  const invoices = new Map<string, z.infer<typeof invoiceRows>[number]>()
  for (let from = 0; from < ids.length; from += 200) {
    const some = rowsOf('the invoices', invoiceRows, await db.from('invoice_balances').select('id, number, date, due_on, total_cents').in('id', ids.slice(from, from + 200)))
    for (const invoice of some) invoices.set(invoice.id, invoice)
  }
  const places = new Map(rowsOf('the locations', named, await db.from('locations').select('id, name').eq('client_id', row.client_id)).map((place) => [place.id, place.name]))
  const credits = await creditsOf(db, row, ids)
  return frozen.flatMap((line) => {
    const invoice = invoices.get(line.invoice_id)
    if (!invoice) return []
    const memos = credits.get(line.invoice_id) ?? []
    const billable = invoice.total_cents - memos.reduce((sum, memo) => sum + memo.cents, 0)
    return [
      {
        invoiceId: line.invoice_id,
        number: invoice.number,
        date: invoice.date,
        dueOn: invoice.due_on,
        locationId: line.location_id,
        locationName: places.get(line.location_id) ?? '',
        totalCents: invoice.total_cents,
        paidCents: Math.max(0, billable - line.owed_cents),
        owedCents: line.owed_cents,
        daysOverdue: Math.max(0, dayNumber(row.as_of) - dayNumber(invoice.due_on)),
        revision: line.revision,
        ...(memos.length > 0 ? { credits: memos } : {}),
      },
    ]
  })
}

/**
 * Each invoice's credit memos as they stood when the statement was prepared, oldest first: issued by
 * then and not yet voided then, so the rows add up to the owed the statement froze. Dated in the
 * business's time zone.
 */
async function creditsOf(db: SupabaseClient, row: Row, ids: readonly string[]): Promise<Map<string, StatementCredit[]>> {
  const timeZone = rowsOf('the business', z.object({ time_zone: z.string() }), await db.from('businesses').select('time_zone').eq('id', row.business_id).single()).time_zone
  const day = new Intl.DateTimeFormat('en-CA', { timeZone })
  const prepared = Date.parse(row.prepared_at)
  const credits = new Map<string, StatementCredit[]>()
  for (let from = 0; from < ids.length; from += 200) {
    const memos = rowsOf(
      'the credit memos',
      memoRows,
      await db
        .from('credit_memos')
        .select('invoice_id, number, total_cents, created_at, voided_at, credit_memo_items (reason)')
        .in('invoice_id', ids.slice(from, from + 200))
        .neq('status', 'draft')
        .lte('created_at', row.prepared_at)
        .order('created_at'),
    )
    for (const memo of memos) {
      if (memo.voided_at && Date.parse(memo.voided_at) <= prepared) continue
      const reasons = creditReasons.filter((reason) => memo.credit_memo_items.some((item) => item.reason === reason))
      const credit: StatementCredit = { number: memo.number, date: day.format(new Date(memo.created_at)), cents: memo.total_cents, reasons }
      credits.set(memo.invoice_id, [...(credits.get(memo.invoice_id) ?? []), credit])
    }
  }
  return credits
}

async function clientNames(db: SupabaseClient, row: Row) {
  const client = rowsOf('the client', z.object({ name: z.string() }), await db.from('clients').select('name').eq('id', row.client_id).single()).name
  const location = row.location_id ? rowsOf('the location', z.object({ name: z.string() }), await db.from('locations').select('name').eq('id', row.location_id).single()).name : undefined
  return { client, location }
}

function recordOf(row: Row, names: { client: string; location?: string }, invoiceCount: number, preparedBy?: string): StatementRecord {
  const failed = row.send_result?.failed ?? null
  return {
    id: row.id,
    number: row.number,
    clientId: row.client_id,
    clientName: names.client,
    ...(row.location_id ? { locationId: row.location_id, locationName: names.location ?? '' } : {}),
    asOf: row.as_of,
    status: row.status,
    totals: { owedCents: row.total_cents, overdueCents: 0, creditCents: row.credit_cents, dueCents: Math.max(0, row.total_cents - row.credit_cents) },
    invoiceCount,
    preparedAt: row.prepared_at,
    ...(preparedBy ? { preparedBy } : {}),
    ...(row.sent_at ? { sentAt: row.sent_at } : {}),
    sentTo: row.sent_to,
    ready: row.pdf_path !== null,
    ...(failed && failed.length > 0 ? { failure: failed.join(', ') } : row.files_error ? { failure: row.files_error } : {}),
    ...(row.cancel_reason ? { cancelReason: row.cancel_reason } : {}),
  }
}

export function createOfficeStatementStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): OfficeStatementStore {
  /** The person's first office, as the screens open it. */
  async function businessId(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', z.array(z.object({ business_id: z.string() })), result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const person = async () => ({ p_user: userId, p_via: via, p_business: await businessId() })

  return {
    async mayManage() {
      return rowsOf('the permission', z.boolean(), await asPerson.rpc('may_manage_payments', { p_business: await businessId() }))
    },
    async openingBalanceSet() {
      const result = await asPerson.from('business_settings').select('opening_balance').eq('business_id', await businessId()).maybeSingle()
      return rowsOf('the opening balance', z.object({ opening_balance: z.unknown() }).nullable(), result)?.opening_balance != null
    },
    async prepare({ clientId, locationId, asOf, replaces, requestId }) {
      const answer = savedBy(
        'Preparing the statement',
        await asServer.rpc('prepare_statement', { ...(await person()), p_client: clientId, p_location: locationId ?? null, p_as_of: asOf ?? null, p_replaces: replaces ?? null, p_request: requestId }),
      )
      const { statement, number } = z.object({ statement: z.string().nullable(), number: z.number().optional() }).parse(answer)
      return { statementId: statement, ...(number !== undefined ? { number } : {}) }
    },
    async cancel(statementId, reason) {
      savedBy('Dropping the statement', await asServer.rpc('cancel_statement', { ...(await person()), p_statement: statementId, p_reason: reason }))
    },
    async requestSend(statementId, to, requestId) {
      const answer = savedBy('Sending the statement', await asServer.rpc('request_statement_send', { ...(await person()), p_statement: statementId, p_to: to ?? null, p_request: requestId }))
      return z.object({ round: z.number() }).parse(answer).round
    },
    async list({ clientId, status, limit }) {
      const business = await businessId()
      let query = asPerson.from('statements').select(`${statementColumns}, statement_invoices (count)`).eq('business_id', business)
      if (clientId) query = query.eq('client_id', clientId)
      if (status) query = query.eq('status', status)
      const rows = rowsOf('the statements', z.array(statementRow.extend({ statement_invoices: z.array(z.object({ count: z.number() })) })), await query.order('prepared_at', { ascending: false }).limit(limit))
      const clients = new Map(rowsOf('the clients', named, await asPerson.from('clients').select('id, name').eq('business_id', business)).map((row) => [row.id, row.name]))
      const places = new Map(rowsOf('the locations', named, await asPerson.from('locations').select('id, name').eq('business_id', business)).map((row) => [row.id, row.name]))
      const order: Record<StatementStatus, number> = { draft: 0, sent: 1, canceled: 2 }
      return rows
        .map((row) => recordOf(row, { client: clients.get(row.client_id) ?? '', ...(row.location_id ? { location: places.get(row.location_id) ?? '' } : {}) }, row.statement_invoices[0]?.count ?? 0))
        .sort((a, b) => order[a.status] - order[b.status] || b.preparedAt.localeCompare(a.preparedAt))
    },
    async get(statementId) {
      const business = await businessId()
      const row = rowsOf('the statement', statementRow.nullable(), await asPerson.from('statements').select(statementColumns).eq('id', statementId).eq('business_id', business).maybeSingle())
      if (!row) return undefined
      const [lines, names, sends, payments, preparer] = await Promise.all([
        linesOf(asPerson, row),
        clientNames(asPerson, row),
        asPerson.from('statement_sends').select('id, statement_id, business_id, email, round, status, created_at, sent_at, copy').eq('statement_id', statementId).order('round').order('email').then((result) => rowsOf('the sends', sendRows, result)),
        asPerson
          .from('payment_balances')
          .select('id, received_on, amount_cents, reference, reversed')
          .eq('statement_id', statementId)
          .order('received_on', { ascending: false })
          .then((result) => rowsOf('the payments', z.array(z.object({ id: z.string(), received_on: z.string(), amount_cents: z.number(), reference: z.string().nullable(), reversed: z.boolean() })), result)),
        row.prepared_by ? asPerson.from('memberships').select('name').eq('id', row.prepared_by).maybeSingle().then((result) => rowsOf('who prepared it', z.object({ name: z.string() }).nullable(), result)?.name) : undefined,
      ])
      const sections = statementSections(lines)
      const link = async (path: string | null) => {
        if (!path) return undefined
        const { data, error } = await asServer.storage.from(BUCKET).createSignedUrl(path, OFFICE_LINK_SECONDS)
        if (error) throw new Error('Linking to the statement’s file failed')
        return data.signedUrl
      }
      const [pdf, sheet] = await Promise.all([link(row.pdf_path), link(row.sheet_path)])
      const record = recordOf(row, names, lines.length, preparer)
      const detail: StatementDetail = {
        ...record,
        totals: statementTotals(sections, row.credit_cents),
        sections,
        ...(pdf ? { files: { pdf, ...(sheet ? { sheet } : {}) } } : {}),
        sends: sends.map((send) => ({ to: send.email, round: send.round, status: send.status, at: send.sent_at ?? send.created_at })),
        payments: payments.filter((payment) => !payment.reversed).map((payment) => ({ id: payment.id, receivedOn: payment.received_on, amountCents: payment.amount_cents, ...(payment.reference ? { reference: payment.reference } : {}) })),
      }
      return detail
    },
  }
}

const businessRow = z.object({
  name: z.string(),
  address: z.array(z.string()),
  email: z.string(),
  phone: z.string(),
  business_settings: z.union([z.object({ payments: z.unknown() }), z.array(z.object({ payments: z.unknown() })).transform((rows) => rows[0] ?? null)]).nullable(),
})

export function createStatementDesk(asServer: SupabaseClient): StatementDesk {
  const files = () => asServer.storage.from(BUCKET)
  const invoices = createWorkerStore(asServer)
  const read = async (statementId: string) => rowsOf('the statement', statementRow, await asServer.from('statements').select(statementColumns).eq('id', statementId).single())

  async function business(id: string) {
    return rowsOf('the business', businessRow, await asServer.from('businesses').select('name, address, email, phone, business_settings (payments)').eq('id', id).single())
  }
  async function termsOf(row: Row, payments: unknown): Promise<number> {
    const own = rowsOf('the client’s terms', z.object({ payments: z.record(z.string(), z.unknown()) }).nullable(), await asServer.from('client_settings').select('payments').eq('client_id', row.client_id).maybeSingle())
    const terms = own?.payments.terms
    return isTerms(terms) ? terms : paymentSettingsOf(payments).terms
  }
  /** Invoices voided since the client's last statement (a month before, at first), with what replaced each. */
  async function voidedSince(row: Row): Promise<{ number: string; replacedBy?: string }[]> {
    const earlier = rowsOf(
      'the last statement',
      z.array(z.object({ prepared_at: z.string() })),
      await asServer.from('statements').select('prepared_at').eq('client_id', row.client_id).neq('status', 'canceled').lt('prepared_at', row.prepared_at).order('prepared_at', { ascending: false }).limit(1),
    )[0]
    const since = earlier?.prepared_at ?? new Date(Date.parse(`${row.as_of}T00:00:00Z`) - 31 * 86_400_000).toISOString()
    let query = asServer.from('invoices').select('id, number').eq('client_id', row.client_id).eq('status', 'void').gte('voided_at', since).lte('voided_at', row.prepared_at)
    if (row.location_id) query = query.eq('location_id', row.location_id)
    const voided = rowsOf('the voided invoices', z.array(z.object({ id: z.string(), number: z.string() })), await query.order('number'))
    if (voided.length === 0) return []
    const replacing = rowsOf('the replacements', z.array(z.object({ number: z.string(), replaces: z.string() })), await asServer.from('invoices').select('number, replaces').in('replaces', voided.map((invoice) => invoice.id)))
    return voided.map((invoice) => {
      const by = replacing.find((replacement) => replacement.replaces === invoice.id)
      return { number: invoice.number, ...(by ? { replacedBy: by.number } : {}) }
    })
  }

  async function documentOf(row: Row): Promise<StatementDocument> {
    const [found, lines, names, voided] = await Promise.all([business(row.business_id), linesOf(asServer, row), clientNames(asServer, row), voidedSince(row)])
    const sections = statementSections(lines)
    return {
      language: row.language,
      business: { name: found.name, address: found.address, email: found.email, phone: found.phone },
      client: names.client,
      ...(names.location ? { location: names.location } : {}),
      number: row.number,
      asOf: row.as_of,
      terms: await termsOf(row, found.business_settings?.payments),
      sections,
      totals: statementTotals(sections, row.credit_cents),
      voided,
    }
  }

  /** One file; a failure is tried once more, since a few hundred are read in a row. */
  async function download(bucket: string, path: string, again = true): Promise<Uint8Array> {
    const { data, error } = await asServer.storage.from(bucket).download(path)
    if (data) return new Uint8Array(await data.arrayBuffer())
    if (again) return download(bucket, path, false)
    throw new Error(`Reading an invoice’s PDF failed (${bucket}/${path.split('/').at(-1)}: ${error?.message ?? 'no file'})`)
  }

  /** Where a statement copy of an imported invoice is kept, by its revision. */
  const copyPath = (businessId: string, invoiceId: string, revision: number) => `${businessId}/invoices/${invoiceId}-r${revision}.pdf`

  /**
   * Where each invoice's PDF is: its signed copy (never revised), its issued copy, or the copy drawn for
   * statements; no bucket when there is none yet.
   */
  async function sourcesOf(invoiceIds: string[]): Promise<{ invoiceId: string; bucket?: 'invoices' | 'statements'; path: string }[]> {
    const rows: { id: string; business_id: string; pdf_path: string | null; revision: number }[] = []
    const signed = new Map<string, string>()
    for (let from = 0; from < invoiceIds.length; from += 200) {
      const some = invoiceIds.slice(from, from + 200)
      rows.push(...rowsOf('the invoices', z.array(z.object({ id: z.string(), business_id: z.string(), pdf_path: z.string().nullable(), revision: z.number() })), await asServer.from('invoices').select('id, business_id, pdf_path, revision').in('id', some)))
      const copies = rowsOf('the signed copies', z.array(z.object({ invoice_id: z.string(), signed_pdf_path: z.string() })), await asServer.from('deliveries').select('invoice_id, signed_pdf_path').in('invoice_id', some).not('signed_pdf_path', 'is', null))
      for (const copy of copies) if (!signed.has(copy.invoice_id)) signed.set(copy.invoice_id, copy.signed_pdf_path)
    }
    const kept = new Set<string>()
    for (const businessId of new Set(rows.map((row) => row.business_id))) {
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await files().list(`${businessId}/invoices`, { limit: 1000, offset })
        if (error) throw new Error('Listing the drawn copies failed')
        for (const item of data) kept.add(`${businessId}/invoices/${item.name}`)
        if (data.length < 1000) break
      }
    }
    const byId = new Map(rows.map((row) => [row.id, row]))
    return invoiceIds.map((invoiceId) => {
      const row = byId.get(invoiceId)
      if (!row) throw new Error('An invoice on the statement is missing')
      const signedPath = row.revision === 1 ? signed.get(invoiceId) : undefined
      if (signedPath) return { invoiceId, bucket: 'invoices' as const, path: signedPath }
      if (row.pdf_path) return { invoiceId, bucket: 'invoices' as const, path: row.pdf_path }
      const drawn = copyPath(row.business_id, invoiceId, row.revision)
      return kept.has(drawn) ? { invoiceId, bucket: 'statements' as const, path: drawn } : { invoiceId, path: drawn }
    })
  }

  async function members(businessId: string) {
    const result = await asServer.from('memberships').select('id, language, roles!inner (permissions)').eq('business_id', businessId).is('removed_at', null).contains('roles.permissions', ['payments.manage'])
    return rowsOf('who keeps payments', z.array(z.object({ id: z.string(), language: z.enum(['en', 'es']) })), result)
  }

  return {
    async withoutFiles(limit) {
      const result = await asServer.from('statements').select('id').eq('status', 'draft').is('pdf_path', null).is('files_error', null).order('prepared_at').limit(limit)
      return rowsOf('the statements', z.array(z.object({ id: z.string() })), result).map((row) => row.id)
    },
    async facts(statementId) {
      const row = await read(statementId)
      const document = await documentOf(row)
      const found = await business(row.business_id)
      const saved = z.object({ statements: z.object({ attach: z.enum(statementAttachments).optional() }).optional() }).catch({}).parse(found.business_settings?.payments ?? {})
      return {
        businessId: row.business_id,
        document,
        attach: saved.statements?.attach ?? 'both',
        fileName: (kind) => statementFileName({ number: row.number, client: document.location ? `${document.client} ${document.location}` : document.client, asOf: row.as_of }, kind),
      }
    },
    async missingCopies(invoiceIds) {
      return (await sourcesOf(invoiceIds)).filter((source) => source.bucket === undefined).map((source) => source.invoiceId)
    },
    async drawCopy(invoiceId) {
      const { business_id, revision } = rowsOf('the invoice', z.object({ business_id: z.string(), revision: z.number() }), await asServer.from('invoices').select('business_id, revision').eq('id', invoiceId).single())
      const bytes = await drawInvoice((await invoices.read(invoiceId)).document)
      const { error } = await files().upload(copyPath(business_id, invoiceId, revision), bytes, { contentType: 'application/pdf', upsert: true })
      if (error) throw new Error('Keeping an invoice’s copy failed')
    },
    async invoicePdfs(invoiceIds) {
      const found = new Map<string, Uint8Array>()
      const sources = await sourcesOf(invoiceIds)
      // A few at a time: the files are small, the waiting is the network's.
      for (let from = 0; from < sources.length; from += 8)
        await Promise.all(
          sources.slice(from, from + 8).map(async (source) => {
            if (source.bucket) found.set(source.invoiceId, await download(source.bucket, source.path))
          }),
        )
      return found
    },
    async countTry(statementId) {
      const { data, error } = await asServer.rpc('count_statement_files_try', { p_statement: statementId })
      if (error) throw new Error(`Counting the tries failed: ${error.code}`)
      return typeof data === 'number' ? data : 0
    },
    async madeProgress(statementId) {
      savedBy('Noting progress', await asServer.rpc('reset_statement_files_try', { p_statement: statementId }))
    },
    async wakeAgain() {
      savedBy('Waking the worker', await asServer.rpc('wake_statement_worker_now'))
    },
    async keepFiles(statementId, { pdf, csv }) {
      const row = await read(statementId)
      const folder = `${row.business_id}/${row.id}`
      const keep = async (name: string, body: Uint8Array | string, contentType: string) => {
        const kept = await files().upload(`${folder}/${name}`, body, { contentType, upsert: false })
        // Kept by a run that ended before it could say so: the same frozen statement, so it stands.
        if (kept.error && !/exists/i.test(kept.error.message)) throw new Error(`Keeping the statement’s ${contentType === 'text/csv' ? 'spreadsheet' : 'PDF'} failed`)
        return `${folder}/${name}`
      }
      const pdfPath = await keep(pdf.name, pdf.bytes, 'application/pdf')
      const sheetPath = csv ? await keep(csv.name, csv.text, 'text/csv') : null
      savedBy('Recording the statement’s files', await asServer.rpc('keep_statement_files', { p_statement: statementId, p_pdf: pdfPath, p_sheet: sheetPath, p_error: null }))
    },
    async filesFailed(statementId, problem) {
      savedBy('Recording why the files failed', await asServer.rpc('keep_statement_files', { p_statement: statementId, p_pdf: null, p_sheet: null, p_error: problem }))
    },
    async automaticCandidates() {
      const result = await asServer.from('statements').select('id, statement_sends (id)').eq('status', 'draft').eq('prepared_via', 'system').not('pdf_path', 'is', null).limit(50)
      return rowsOf('the statements', z.array(z.object({ id: z.string(), statement_sends: z.array(z.object({ id: z.string() })) })), result)
        .filter((row) => row.statement_sends.length === 0)
        .map((row) => row.id)
    },
    async sendAutomatically(statementId) {
      return z.number().nullable().parse(savedBy('Sending the statement by itself', await asServer.rpc('send_statement_automatically', { p_statement: statementId })))
    },
    async claim(statementId, limit) {
      const rows = rowsOf('the addresses waiting', sendRows, await asServer.rpc('claim_statement_sends', { p_statement: statementId ?? null, p_limit: limit }))
      return rows.map((row): ClaimedSend => ({ id: row.id, statementId: row.statement_id, businessId: row.business_id, email: row.email }))
    },
    async message(statementId): Promise<StatementMessage> {
      const row = await read(statementId)
      if (!row.pdf_path) throw new Error('The statement has no PDF yet')
      const document = await documentOf(row)
      const folder = row.pdf_path.slice(0, row.pdf_path.lastIndexOf('/'))
      const fileName = row.pdf_path.slice(row.pdf_path.lastIndexOf('/') + 1)
      const listed = await files().list(folder)
      const bytes = z.number().catch(0).parse(listed.data?.find((file) => file.name === fileName)?.metadata?.size)
      const sign = async (path: string, seconds: number) => {
        const { data, error } = await files().createSignedUrl(path, seconds)
        if (error) throw new Error('Linking to the statement’s file failed')
        return data.signedUrl
      }
      const [attachUrl, linkUrl, sheetUrl] = await Promise.all([sign(row.pdf_path, ATTACH_SECONDS), sign(row.pdf_path, statementLinkSeconds), row.sheet_path ? sign(row.sheet_path, statementLinkSeconds) : undefined])
      return {
        businessId: row.business_id,
        language: row.language,
        business: document.business.name,
        client: document.client,
        ...(document.location ? { location: document.location } : {}),
        number: row.number,
        asOf: row.as_of,
        terms: document.terms,
        document: { totals: document.totals, sections: document.sections },
        pdf: { fileName, bytes, attachUrl, linkUrl },
        ...(sheetUrl ? { sheetUrl } : {}),
      }
    },
    async finish(sendId, problem): Promise<SettledRound | null> {
      const answer = settledAnswer.parse(savedBy('Recording the send', await asServer.rpc('finish_statement_send', { p_send: sendId, p_ok: problem === undefined, p_error: problem ?? null })))
      return answer && { statementId: answer.statement, businessId: answer.business, round: answer.round, sent: answer.sent, via: answer.via, request: answer.request }
    },
    async claimReceipts(limit) {
      return rowsOf('the receipts due', z.array(z.object({ id: z.string(), email: z.string() })), await asServer.rpc('claim_payment_receipts', { p_limit: limit }))
    },
    async receiptFacts(receiptId) {
      return receiptFacts.parse(savedBy('Reading the receipt', await asServer.rpc('payment_receipt_facts', { p_receipt: receiptId })))
    },
    async finishReceipt(receiptId, problem) {
      savedBy('Recording the receipt', await asServer.rpc('finish_payment_receipt', { p_receipt: receiptId, p_ok: problem === undefined, p_error: problem ?? null }))
    },
    async claimCreditNotices(limit) {
      return rowsOf('the credit memo emails due', z.array(z.object({ id: z.string(), email: z.string() })), await asServer.rpc('claim_credit_memo_notices', { p_limit: limit }))
    },
    async creditNoticeFacts(noticeId) {
      return creditNoticeFacts.parse(savedBy('Reading the credit memo email', await asServer.rpc('credit_memo_notice_facts', { p_notice: noticeId })))
    },
    async finishCreditNotice(noticeId, problem) {
      savedBy('Recording the credit memo email', await asServer.rpc('finish_credit_memo_notice', { p_notice: noticeId, p_ok: problem === undefined, p_error: problem ?? null }))
    },
    async dayOf(statementId) {
      const row = await read(statementId)
      const { client } = await clientNames(asServer, row)
      return { businessId: row.business_id, asOf: row.as_of, byClock: row.prepared_via === 'system', number: row.number, client }
    },
    async clockDay(businessId, asOf) {
      const result = await asServer.from('statements').select('id, status, pdf_path, files_error, statement_sends (status)').eq('business_id', businessId).eq('as_of', asOf).eq('prepared_via', 'system')
      const rows = rowsOf(
        'the clock’s statements',
        z.array(z.object({ id: z.string(), status: z.string(), pdf_path: z.string().nullable(), files_error: z.string().nullable(), statement_sends: z.array(z.object({ status: z.string() })) })),
        result,
      )
      return {
        drafts: rows.filter((row) => row.status === 'draft').length,
        withoutFiles: rows.filter((row) => row.status === 'draft' && !row.pdf_path && !row.files_error).length,
        sent: rows.filter((row) => row.status === 'sent').length,
        waiting: rows.filter((row) => row.statement_sends.some((send) => send.status === 'waiting' || send.status === 'sending')).length,
      }
    },
    async notify(businessId, kind, words, key, path) {
      const [people, host] = await Promise.all([members(businessId), loadAppHost(asServer, businessId)])
      if (people.length === 0) return
      const now = new Date().toISOString()
      const { error } = await asServer.from('notifications').upsert(
        people.map((person) => ({
          business_id: businessId,
          membership_id: person.id,
          event: kind,
          channel: 'in_app',
          language: person.language as Language,
          payload: { ...words(person.language), ...(host ? { link: appLink(host, path) } : {}) },
          dedupe_key: `${key}:${person.id}`,
          status: 'sent',
          sent_at: now,
        })),
        { onConflict: 'dedupe_key', ignoreDuplicates: true },
      )
      if (error) throw new Error(`Telling the office failed: ${error.message}`)
    },
  }
}
