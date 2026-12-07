/**
 * Statements (payments-spec.md, section 8): the office prepares one for a client (or the clock does,
 * on the statement day), its files are built (the PDF with every invoice, and the spreadsheet), and it
 * is sent to the client's billing contacts, with copies, once to each address. Someone whose role
 * keeps payments asks; the database decides what is owed, numbers it and keeps each send once. An
 * AI agent calls the same actions ("prepare and send Hospitales' statement").
 */
import type { EmailSender } from '../adapters/emailSender.ts'
import { creditMemoEmail, type CreditMemoFacts } from '../core/creditMemoEmail.ts'
import { RefusedError } from '../core/orderInput.ts'
import { receiptEmail, type ReceiptFacts } from '../core/receiptEmail.ts'
import { type Language, statementEmail, statementNotice, type StatementNotice } from '../core/statementEmail.ts'
import { drawStatement, type StatementDocument } from '../core/statementPdf.ts'
import {
  attachLimitBytes,
  cancelStatementInput,
  getStatementInput,
  listStatementsInput,
  prepareStatementInput,
  sendStatementInput,
  statementCsv,
  type StatementDetail,
  statementHeadings,
  type StatementRecord,
  statementStatuses,
} from '../core/statements.ts'
import { parsed } from './chefOrders.ts'

/** What the person asking may do and read (their own rights; the database checks again). */
export interface OfficeStatementStore {
  mayManage(): Promise<boolean>
  /** Whether the business has set its opening balance: no statement is sent before. */
  openingBalanceSet(): Promise<boolean>
  /** Null when nothing is owed. A retry, or the same client the same day, answers the one prepared. */
  prepare(request: { clientId: string; locationId?: string; asOf?: string; replaces?: string; requestId: string }): Promise<{ statementId: string | null; number?: number }>
  cancel(statementId: string, reason: string): Promise<void>
  /** Opens a send's round (or puts the failed addresses back, for Try again); answers the round. */
  requestSend(statementId: string, to: string[] | undefined, requestId: string): Promise<number>
  list(filter: { clientId?: string; status?: (typeof statementStatuses)[number]; limit: number }): Promise<StatementRecord[]>
  get(statementId: string): Promise<StatementDetail | undefined>
}

/** One address waiting to be sent, taken by this run only. */
export interface ClaimedSend {
  id: string
  statementId: string
  businessId: string
  email: string
}

/** How a round ended, once none of its addresses is left waiting. */
export interface SettledRound {
  statementId: string
  businessId: string
  round: number
  sent: boolean
  /** 'system' when the clock sent it. */
  via: string
  request: string
}

/** What a statement's email needs: its facts and links to its files. */
export interface StatementMessage {
  businessId: string
  language: Language
  business: string
  client: string
  location?: string
  number: number
  asOf: string
  terms: number
  document: Pick<StatementDocument, 'totals' | 'sections'>
  pdf: { fileName: string; bytes: number; attachUrl: string; linkUrl: string }
  sheetUrl?: string
}

/** The server's side: building files, sending, and telling the office. */
export interface StatementDesk {
  /** Drafts still without their files, oldest first. */
  withoutFiles(limit: number): Promise<string[]>
  /** What the files are made of, as frozen when prepared. */
  facts(statementId: string): Promise<{ businessId: string; document: StatementDocument; attach: 'pdf' | 'both'; fileName: (kind: 'pdf' | 'csv') => string }>
  /** Of these invoices, those with no PDF kept anywhere yet: imported ones, never drawn. */
  missingCopies(invoiceIds: string[]): Promise<string[]>
  /** Draws an imported invoice from its lines, as the app issues one, and keeps the copy for statements. */
  drawCopy(invoiceId: string): Promise<void>
  /** Each invoice's PDF as issued (signed when signed and never revised), or the copy drawn for it. */
  invoicePdfs(invoiceIds: string[]): Promise<Map<string, Uint8Array>>
  /** A step begins: how many have begun since the last one that drew something. */
  countTry(statementId: string): Promise<number>
  /** A step drew something: the count starts again. */
  madeProgress(statementId: string): Promise<void>
  /** Wakes the worker again at once, for the next step. */
  wakeAgain(): Promise<void>
  keepFiles(statementId: string, files: { pdf: { name: string; bytes: Uint8Array }; csv?: { name: string; text: string } }): Promise<void>
  filesFailed(statementId: string, problem: string): Promise<void>
  /** Drafts the clock prepared, with files and not yet sent, to send now if the business sends them by itself. */
  automaticCandidates(): Promise<string[]>
  /** The round opened, or null when not to be sent that way. */
  sendAutomatically(statementId: string): Promise<number | null>
  claim(statementId: string | undefined, limit: number): Promise<ClaimedSend[]>
  message(statementId: string): Promise<StatementMessage>
  finish(sendId: string, problem?: string): Promise<SettledRound | null>
  /** How the clock's statements of that day stand: none left to build, none left to send. */
  dayOf(statementId: string): Promise<{ businessId: string; asOf: string; byClock: boolean; number: number; client: string }>
  clockDay(businessId: string, asOf: string): Promise<{ drafts: number; withoutFiles: number; sent: number; waiting: number }>
  /** Payment receipts and corrections due, taken by this run only. */
  claimReceipts(limit: number): Promise<{ id: string; email: string }[]>
  /** What a receipt's email says, read from the database, and whose sender sends it. */
  receiptFacts(receiptId: string): Promise<ReceiptFacts & { businessId: string }>
  /** Sent, or tried again later (three tries at most). */
  finishReceipt(receiptId: string, problem?: string): Promise<void>
  /** Credit memo emails and void notices due, taken by this run only. */
  claimCreditNotices(limit: number): Promise<{ id: string; email: string }[]>
  /** What a credit memo's email says, read from the database, and whose sender sends it. */
  creditNoticeFacts(noticeId: string): Promise<CreditMemoFacts & { businessId: string }>
  /** Sent, or tried again later (three tries at most). */
  finishCreditNotice(noticeId: string, problem?: string): Promise<void>
  /** Tells the office people who keep payments, once per key. */
  notify(businessId: string, kind: StatementNotice, words: (language: Language) => { title: string; body: string }, key: string, path: string): Promise<void>
}

export type EmailFor = (businessId: string) => Promise<EmailSender>

async function keeper(store: OfficeStatementStore) {
  if (!(await store.mayManage())) throw new RefusedError('not_allowed')
}

/** Invoices drawn in one step: few enough for one request of the worker. */
export const DRAW_STEP = 25
/** Steps that may begin in a row without drawing anything before the files are given up. */
export const MOST_TRIES = 3

/**
 * One step of building a statement's files: the summary and every invoice in one PDF, and the
 * spreadsheet beside it. Invoices never kept are drawn first, a batch a step; the next step puts the
 * PDF together. A step cut short records nothing, so one that begins too often without progress gives up.
 */
export async function buildStep(desk: StatementDesk, statementId: string): Promise<'built' | 'more' | 'failed'> {
  try {
    if ((await desk.countTry(statementId)) > MOST_TRIES) {
      await desk.filesFailed(statementId, 'The files could not be built. Prepare it again, or ask for help.')
      return 'failed'
    }
    const { document, attach, fileName } = await desk.facts(statementId)
    const ids = document.sections.flatMap((section) => section.lines.map((line) => line.invoiceId))
    const missing = await desk.missingCopies(ids)
    if (missing.length > 0) {
      for (const invoiceId of missing.slice(0, DRAW_STEP)) await desk.drawCopy(invoiceId)
      await desk.madeProgress(statementId)
      return 'more'
    }
    const pdf = await drawStatement(document, await desk.invoicePdfs(ids))
    const csv = attach === 'both' ? { name: fileName('csv'), text: statementCsv(document.sections, statementHeadings[document.language]) } : undefined
    await desk.keepFiles(statementId, { pdf: { name: fileName('pdf'), bytes: pdf }, ...(csv ? { csv } : {}) })
    return 'built'
  } catch (error) {
    await desk.filesFailed(statementId, error instanceof Error ? error.message : 'unknown')
    return 'failed'
  }
}

/** Sends what is waiting (one statement's, or all), each address once; answers the rounds that ended. */
export async function deliver(desk: StatementDesk, emailFor: EmailFor, statementId?: string): Promise<{ sent: number; failed: number; settled: SettledRound[] }> {
  const messages = new Map<string, Promise<StatementMessage>>()
  const settled: SettledRound[] = []
  let sent = 0
  let failed = 0
  for (;;) {
    const claimed = await desk.claim(statementId, 20)
    if (claimed.length === 0) break
    for (const send of claimed) {
      let problem: string | undefined
      try {
        if (!messages.has(send.statementId)) messages.set(send.statementId, desk.message(send.statementId))
        const message = await messages.get(send.statementId)!
        const attached = message.pdf.bytes <= attachLimitBytes
        const email = statementEmail({
          language: message.language,
          business: message.business,
          client: message.client,
          ...(message.location ? { location: message.location } : {}),
          number: message.number,
          asOf: message.asOf,
          terms: message.terms,
          totals: message.document.totals,
          locations: message.document.sections.map((section) => ({ name: section.locationName, owedCents: section.owedCents })),
          pdf: attached ? { attached: true } : { attached: false, url: message.pdf.linkUrl },
          ...(message.sheetUrl ? { sheetUrl: message.sheetUrl } : {}),
        })
        const sender = await emailFor(message.businessId)
        await sender.sendNotification(send.email, { ...email, ...(attached ? { attachment: { url: message.pdf.attachUrl, fileName: message.pdf.fileName } } : {}) })
        sent += 1
      } catch (error) {
        problem = error instanceof Error ? error.message : 'unknown'
        failed += 1
      }
      const ended = await desk.finish(send.id, problem)
      if (ended) settled.push(ended)
    }
  }
  return { sent, failed, settled }
}

/** Sends the payment receipts and corrections due, each address once (payments-spec.md, section 9). */
export async function deliverReceipts(desk: StatementDesk, emailFor: EmailFor): Promise<{ sent: number; failed: number }> {
  let sent = 0
  let failed = 0
  for (;;) {
    const claimed = await desk.claimReceipts(20)
    if (claimed.length === 0) break
    for (const receipt of claimed) {
      let problem: string | undefined
      try {
        const { businessId, ...facts } = await desk.receiptFacts(receipt.id)
        await (await emailFor(businessId)).sendNotification(receipt.email, receiptEmail(facts))
        sent += 1
      } catch (error) {
        problem = error instanceof Error ? error.message : 'unknown'
        failed += 1
      }
      await desk.finishReceipt(receipt.id, problem)
    }
  }
  return { sent, failed }
}

/** Sends the credit memo emails and void notices due, each address once. */
export async function deliverCreditNotices(desk: StatementDesk, emailFor: EmailFor): Promise<{ sent: number; failed: number }> {
  let sent = 0
  let failed = 0
  for (;;) {
    const claimed = await desk.claimCreditNotices(20)
    if (claimed.length === 0) break
    for (const notice of claimed) {
      let problem: string | undefined
      try {
        const { businessId, ...facts } = await desk.creditNoticeFacts(notice.id)
        await (await emailFor(businessId)).sendNotification(notice.email, creditMemoEmail(facts))
        sent += 1
      } catch (error) {
        problem = error instanceof Error ? error.message : 'unknown'
        failed += 1
      }
      await desk.finishCreditNotice(notice.id, problem)
    }
  }
  return { sent, failed }
}

/** Tells the office how statements went: one that failed, and the clock's day once it is all built or all sent. */
async function tell(desk: StatementDesk, settled: readonly SettledRound[], built: readonly string[]) {
  const days = new Map<string, { businessId: string; asOf: string }>()
  for (const round of settled) {
    const day = await desk.dayOf(round.statementId)
    if (!round.sent) {
      await desk.notify(round.businessId, 'statement_failed', (language) => statementNotice('statement_failed', language, { count: 1, number: day.number, client: day.client }), `statement_failed:${round.statementId}:${round.request}`, `/office/statements/${round.statementId}`)
    } else if (day.byClock && round.via === 'system') days.set(`${day.businessId}:${day.asOf}:sent`, day)
  }
  for (const statementId of built) {
    const day = await desk.dayOf(statementId)
    if (day.byClock) days.set(`${day.businessId}:${day.asOf}:built`, day)
  }
  for (const [key, day] of days) {
    const counts = await desk.clockDay(day.businessId, day.asOf)
    if (key.endsWith(':sent') && counts.waiting === 0 && counts.sent > 0) {
      await desk.notify(day.businessId, 'statements_sent', (language) => statementNotice('statements_sent', language, { count: counts.sent }), `statements_sent:${day.businessId}:${day.asOf}`, '/office/payments?view=statements')
    }
    if (key.endsWith(':built') && counts.withoutFiles === 0 && counts.drafts > 0) {
      await desk.notify(day.businessId, 'statements_ready', (language) => statementNotice('statements_ready', language, { count: counts.drafts }), `statements_ready:${day.businessId}:${day.asOf}`, '/office/payments?view=statements')
    }
  }
}

/**
 * What the clock wakes every minute when there is work: builds the files still missing, sends what the
 * clock prepared when the business sends by itself, sends every address waiting, tells the office, and
 * sends the payment receipts and credit memo emails due.
 */
export async function runStatementWorker({ desk, emailFor }: { desk: StatementDesk; emailFor: EmailFor }) {
  const problems: string[] = []
  const built: string[] = []
  // One step a request, the oldest statement first; the worker wakes itself again while any is left.
  for (const statementId of await desk.withoutFiles(1)) if ((await buildStep(desk, statementId)) === 'built') built.push(statementId)
  for (const statementId of await desk.automaticCandidates()) {
    try {
      await desk.sendAutomatically(statementId)
    } catch (error) {
      problems.push(`sending ${statementId} automatically: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }
  const { sent, failed, settled } = await deliver(desk, emailFor)
  await tell(desk, settled, built)
  const receipts = await deliverReceipts(desk, emailFor)
  const credits = await deliverCreditNotices(desk, emailFor)
  if ((await desk.withoutFiles(1)).length > 0) await desk.wakeAgain()
  return { built: built.length, sent: sent + receipts.sent + credits.sent, failed: failed + receipts.failed + credits.failed, problems }
}

/**
 * Prepares a statement for a client (or one location) as of a day, today when not said; the worker
 * builds its files, woken at once. `replaces` prepares a draft again, after a late payment. Nothing owed: no statement.
 */
export async function prepareStatement(office: OfficeStatementStore, desk: StatementDesk, input: unknown) {
  const request = parsed(prepareStatementInput, input)
  await keeper(office)
  const prepared = await office.prepare({
    clientId: request.clientId,
    requestId: request.requestId,
    ...(request.locationId ? { locationId: request.locationId } : {}),
    ...(request.asOf ? { asOf: request.asOf } : {}),
    ...(request.replaces ? { replaces: request.replaces } : {}),
  })
  if (!prepared.statementId) return { statementId: null, nothingOwed: true }
  const detail = await office.get(prepared.statementId)
  if (!detail?.ready) await desk.wakeAgain()
  return { statementId: prepared.statementId, number: prepared.number, ready: detail?.ready ?? false }
}

/** Drops a draft, with why. A sent statement never changes. */
export async function cancelStatement(office: OfficeStatementStore, input: unknown) {
  const { statementId, reason } = parsed(cancelStatementInput, input)
  await keeper(office)
  await office.cancel(statementId, reason)
  return { statementId }
}

/**
 * Sends a statement to its client's billing contacts who receive statements, with the business's
 * copies; Try again after a failure; or sends a sent one again to the addresses named. Each address
 * once per send, whatever is retried. Refused until the business has set its opening balance.
 */
export async function sendStatement(office: OfficeStatementStore, desk: StatementDesk, emailFor: EmailFor, input: unknown) {
  const { statementId, to, requestId } = parsed(sendStatementInput, input)
  await keeper(office)
  if (!(await office.openingBalanceSet())) throw new RefusedError('invalid', 'Set the opening balance first (Business → Payments → Opening balance)')
  const round = await office.requestSend(statementId, to, requestId)
  const { sent, failed, settled } = await deliver(desk, emailFor, statementId)
  await tell(desk, settled, [])
  return { statementId, round, sent, failed }
}

/** Statements: a client's, or by status; drafts first, then the newest. */
export async function listStatements(office: OfficeStatementStore, input: unknown) {
  const filter = parsed(listStatementsInput, input ?? {})
  return { statements: await office.list({ ...filter, limit: filter.limit ?? 50 }) }
}

/** One statement: its invoices by location, its files, where it was sent, and the payments that answered it. */
export async function getStatement(office: OfficeStatementStore, input: unknown) {
  const { statementId } = parsed(getStatementInput, input)
  const found = await office.get(statementId)
  if (!found) throw new RefusedError('not_allowed')
  return found
}
