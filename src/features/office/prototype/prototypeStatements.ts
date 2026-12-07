import { RefusedError } from '@core/orderInput'
import type { IsoDate } from '@core/ordering'
import type { OwedInvoiceLine } from '@core/payments'
import { type StatementCredit, type StatementLine, statementSections, statementTotals } from '@core/statements'

import type { ClientOwed, PaymentRecord, PreparedStatement, StatementDetail, StatementRecord, StatementStatus } from '../model/payments'

interface DemoStatement {
  id: string
  number: number
  requestId: string
  clientId: string
  clientName: string
  /** One location's statement; the client's when absent. */
  locationId?: string
  locationName?: string
  asOf: IsoDate
  status: StatementStatus
  lines: StatementLine[]
  creditCents: number
  preparedAt: string
  sentAt?: string
  sentTo: string[]
  sends: StatementDetail['sends']
  cancelReason?: string
}

/**
 * The demo's statements, kept in the tab: frozen from what the ledger says is owed, one a day for a
 * client, prepared again over a draft, sent to the billing contacts who receive them, never changed
 * once sent. No files and no email: the demo only shows where each stands.
 */
export function createPrototypeStatements(
  today: IsoDate,
  ledger: {
    owed: (clientId: string) => ClientOwed
    find: (filter: { statementId: string }) => PaymentRecord[]
    openingBalance: () => unknown
    /** An invoice's credit memos in force, oldest first. */
    creditsOf?: (invoiceId: string) => StatementCredit[]
  },
  recipientsOf: (clientId: string) => string[],
) {
  const statements: DemoStatement[] = []
  let number = 1000

  const lineOf = (invoice: OwedInvoiceLine): StatementLine => {
    const credits = ledger.creditsOf?.(invoice.id) ?? []
    return {
      invoiceId: invoice.id,
      number: invoice.number,
      date: invoice.date,
      dueOn: invoice.dueOn,
      locationId: invoice.locationId,
      locationName: invoice.locationName,
      totalCents: invoice.totalCents,
      paidCents: invoice.paidCents,
      owedCents: invoice.owedCents,
      daysOverdue: invoice.daysOverdue,
      revision: 1,
      ...(credits.length > 0 ? { credits } : {}),
    }
  }

  function recordOf(statement: DemoStatement): StatementRecord {
    const totals = statementTotals(statementSections(statement.lines), statement.creditCents)
    return {
      id: statement.id,
      number: statement.number,
      clientId: statement.clientId,
      clientName: statement.clientName,
      ...(statement.locationId ? { locationId: statement.locationId, locationName: statement.locationName } : {}),
      asOf: statement.asOf,
      status: statement.status,
      totals,
      invoiceCount: statement.lines.length,
      preparedAt: statement.preparedAt,
      preparedBy: 'Demo office',
      ...(statement.sentAt ? { sentAt: statement.sentAt } : {}),
      sentTo: statement.sentTo,
      ready: true,
      ...(statement.cancelReason ? { cancelReason: statement.cancelReason } : {}),
    }
  }

  function prepare({ clientId, clientName, locationId, replaces, requestId }: { clientId: string; clientName: string; locationId?: string; replaces?: string; requestId: string }): PreparedStatement {
    const earlier = statements.find((statement) => statement.requestId === requestId)
    if (earlier) return { statementId: earlier.id, number: earlier.number, ready: true }
    const draft = replaces ? statements.find((statement) => statement.id === replaces) : undefined
    if (replaces && draft?.status !== 'draft') throw new RefusedError('stale')
    if (draft) draft.status = 'canceled'
    const sameDay = statements.find((statement) => statement.clientId === clientId && statement.locationId === locationId && statement.asOf === today && statement.status !== 'canceled')
    if (sameDay) return { statementId: sameDay.id, number: sameDay.number, ready: true }
    // The demo's ledger knows a client by its name. A location's statement lists its invoices only, and no credit: credit is the client's.
    const owed = ledger.owed(clientName)
    const invoices = locationId ? owed.invoices.filter((invoice) => invoice.locationId === locationId) : owed.invoices
    const creditCents = locationId ? 0 : owed.creditCents
    if (invoices.length === 0) return { statementId: null }
    number += 1
    const statement: DemoStatement = {
      id: `statement-${number}`,
      number,
      requestId,
      clientId,
      clientName,
      ...(locationId ? { locationId, locationName: invoices[0]!.locationName } : {}),
      asOf: today,
      status: 'draft',
      lines: invoices.map(lineOf),
      creditCents,
      preparedAt: new Date().toISOString(),
      sentTo: [],
      sends: [],
    }
    statements.push(statement)
    return { statementId: statement.id, number, ready: true }
  }

  function list(filter: { clientId?: string; status?: StatementStatus }): StatementRecord[] {
    return statements
      .filter((statement) => (!filter.clientId || statement.clientId === filter.clientId) && (!filter.status || statement.status === filter.status))
      .sort((a, b) => Number(b.status === 'draft') - Number(a.status === 'draft') || b.number - a.number)
      .map(recordOf)
  }

  function get(statementId: string): StatementDetail {
    const statement = statements.find((each) => each.id === statementId)
    if (!statement) throw new RefusedError('not_allowed')
    return {
      ...recordOf(statement),
      sections: statementSections(statement.lines),
      sends: statement.sends,
      payments: ledger.find({ statementId }).map((payment) => ({ id: payment.id, receivedOn: payment.receivedOn, amountCents: payment.amountCents, ...(payment.reference ? { reference: payment.reference } : {}) })),
    }
  }

  function send(statementId: string, to?: string[]): { sent: number; failed: number } {
    const statement = statements.find((each) => each.id === statementId)
    if (!statement) throw new RefusedError('not_allowed')
    if (statement.status === 'canceled') throw new RefusedError('stale')
    if (statement.status === 'sent' && !to) throw new RefusedError('invalid')
    if (!ledger.openingBalance()) throw new RefusedError('invalid', 'opening_balance')
    const addresses = (to ?? recipientsOf(statement.clientId)).map((address) => address.toLowerCase())
    if (addresses.length === 0) throw new RefusedError('invalid', 'no_recipients')
    const round = Math.max(0, ...statement.sends.map((each) => each.round)) + 1
    const at = new Date().toISOString()
    statement.sends.push(...addresses.map((address) => ({ to: address, round, status: 'sent' as const, at })))
    statement.status = 'sent'
    statement.sentAt ??= at
    statement.sentTo = [...new Set([...statement.sentTo, ...addresses])]
    return { sent: addresses.length, failed: 0 }
  }

  function cancel(statementId: string, reason: string) {
    const statement = statements.find((each) => each.id === statementId)
    if (!statement) throw new RefusedError('not_allowed')
    if (statement.status !== 'draft') throw new RefusedError('stale')
    statement.status = 'canceled'
    statement.cancelReason = reason
  }

  return { prepare, list, get, send, cancel }
}
