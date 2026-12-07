/**
 * Statements (payments-spec.md, section 8): one client's request for payment as of a day, its
 * invoices grouped by location, oldest first, with what each owed when it was prepared. The database
 * freezes the list (`prepare_statement`); these shape it for the summary page, the spreadsheet and
 * the email, and read the statement settings. Pure, no I/O.
 */
import * as z from 'zod'

import type { CreditReason } from './creditMemos.ts'
import type { Cents } from './money.ts'
import { oldestFirst, statementAttachments, statementCopies, type StatementCopies, statementGroupings, statementIncludes, statementSendings, usualStatementCopies } from './payments.ts'

/** A credit memo on a statement's invoice, as it stood when the statement was prepared (a memo voided since stays). */
export interface StatementCredit {
  number: string
  date: string
  cents: Cents
  /** Each reason its lines give, once, in the memo's order. */
  reasons: CreditReason[]
}

/**
 * One invoice on a statement, as it stood when the statement was prepared. Its total, less its
 * credit memos, less what was paid, is what it owes.
 */
export interface StatementLine {
  invoiceId: string
  number: string
  date: string
  dueOn: string
  locationId: string
  locationName: string
  totalCents: Cents
  paidCents: Cents
  owedCents: Cents
  daysOverdue: number
  revision: number
  /** Its credit memos, oldest first, each listed under it. */
  credits?: StatementCredit[]
}

/** A location's part of a statement. */
export interface StatementSection {
  locationId: string
  locationName: string
  lines: StatementLine[]
  owedCents: Cents
  overdueCents: Cents
}

export interface StatementTotals {
  owedCents: Cents
  overdueCents: Cents
  creditCents: Cents
  /** What is owed less the client's credit, never below zero. */
  dueCents: Cents
}

const sum = (amounts: readonly Cents[]): Cents => amounts.reduce((total, amount) => total + amount, 0)

/** The invoices still owing, by location (by name), each location's oldest first. */
export function statementSections(lines: readonly StatementLine[]): StatementSection[] {
  const places = new Map<string, StatementLine[]>()
  for (const line of lines) if (line.owedCents > 0) places.set(line.locationId, [...(places.get(line.locationId) ?? []), line])
  return [...places.values()]
    .map((owing) => {
      const sorted = oldestFirst(owing)
      return {
        locationId: sorted[0]!.locationId,
        locationName: sorted[0]!.locationName,
        lines: sorted,
        owedCents: sum(sorted.map((line) => line.owedCents)),
        overdueCents: sum(sorted.filter((line) => line.daysOverdue > 0).map((line) => line.owedCents)),
      }
    })
    .sort((a, b) => a.locationName.localeCompare(b.locationName) || a.locationId.localeCompare(b.locationId))
}

/** What the whole statement owes, and what is due once the client's credit is taken off. */
export function statementTotals(sections: readonly StatementSection[], creditCents: Cents): StatementTotals {
  const owedCents = sum(sections.map((section) => section.owedCents))
  return { owedCents, overdueCents: sum(sections.map((section) => section.overdueCents)), creditCents, dueCents: Math.max(0, owedCents - creditCents) }
}

/** "S-1042". */
export const statementNumber = (number: number): string => `S-${number}`

/** "2026-12-01_S-1042_Hospitales.pdf": letters and digits only, accents dropped. */
export function statementFileName({ number, client, asOf }: { number: number; client: string; asOf: string }, kind: 'pdf' | 'csv'): string {
  const name = client
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return `${asOf}_${statementNumber(number)}${name ? `_${name}` : ''}.${kind}`
}

export interface StatementHeadings {
  location: string
  number: string
  date: string
  due: string
  total: string
  paid: string
  owed: string
  overdue: string
  /** The column naming each row's type, and the type of an invoice's row. */
  type: string
  invoice: string
  /** The column giving a credit memo's reasons. */
  reason: string
  /** The row type of a credit memo's row: "Credit memo". */
  creditMemo: string
  /** Each reason, as the row says it. */
  reasons: Record<CreditReason, string>
}

/** Quoted where it holds a comma, quote or line break, or would start a formula (a negative amount is a number, left as it is). */
const cell = (value: string): string => (/[",\n\r]/.test(value) || (/^[=+\-@]/.test(value) && !/^-\d+\.\d{2}$/.test(value)) ? `"${value.replace(/"/g, '""')}"` : value)
const dollars = (cents: Cents): string => (cents / 100).toFixed(2)

/**
 * The spreadsheet beside the PDF: one row per invoice, in the summary's order, as the office's export
 * writes it, each credit memo a row of its own under its invoice, typed "Credit memo", its amount
 * negative in the Total column, so each invoice's rows add up to what it owes.
 */
export function statementCsv(sections: readonly StatementSection[], words: StatementHeadings): string {
  const head = [words.location, words.type, words.number, words.date, words.due, words.total, words.paid, words.owed, words.overdue, words.reason]
  const rows = sections.flatMap((section) =>
    section.lines.flatMap((line) => [
      [section.locationName, words.invoice, line.number, line.date, line.dueOn, dollars(line.totalCents), dollars(line.paidCents), dollars(line.owedCents), String(line.daysOverdue), ''],
      ...(line.credits ?? []).map((credit) => [section.locationName, words.creditMemo, credit.number, credit.date, '', dollars(-credit.cents), '', '', '', credit.reasons.map((reason) => words.reasons[reason]).join(', ')]),
    ]),
  )
  return `﻿${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}

/** The statement settings in force (spec section 7); a key left out, or not a choice, is its default. */
export interface StatementSettings {
  day: number | 'off'
  sending: (typeof statementSendings)[number]
  includes: (typeof statementIncludes)[number]
  grouping: (typeof statementGroupings)[number]
  copyTo: StatementCopies
  attach: (typeof statementAttachments)[number]
}

const settingsSchema = z.object({
  day: z.union([z.number().int().min(1).max(28), z.literal('off')]).catch(1),
  sending: z.enum(statementSendings).catch('review'),
  includes: z.enum(statementIncludes).catch('owed'),
  grouping: z.enum(statementGroupings).catch('client'),
  copyTo: statementCopies.catch(usualStatementCopies),
  attach: z.enum(statementAttachments).catch('both'),
})

export function statementSettingsOf(saved: unknown): StatementSettings {
  const given = saved !== null && typeof saved === 'object' ? saved : {}
  return settingsSchema.parse(given)
}

/** Whether statements are prepared by the clock today. */
export const statementDayIsToday = (day: StatementSettings['day'], today: string): boolean => day !== 'off' && Number(today.slice(8, 10)) === day

const requestId = z.uuid()
const email = z.email().max(254)

/** Preparing a statement for a client (or one of its locations), as of a day (today when left out); `replaces` prepares a draft again. */
export const prepareStatementInput = z.object({
  clientId: z.uuid(),
  locationId: z.uuid().optional(),
  asOf: z.iso.date().optional(),
  replaces: z.uuid().optional(),
  requestId,
})

/** Dropping a draft, with why. */
export const cancelStatementInput = z.object({ statementId: z.uuid(), reason: z.string().trim().min(1).max(280) })

/** Sending (or sending again): to its billing contacts who receive statements, or to the addresses named. */
export const sendStatementInput = z.object({
  statementId: z.uuid(),
  to: z
    .array(email)
    .min(1)
    .max(20)
    .refine((list) => new Set(list.map((each) => each.toLowerCase())).size === list.length)
    .optional(),
  requestId,
})

export const statementStatuses = ['draft', 'sent', 'canceled'] as const
export type StatementStatus = (typeof statementStatuses)[number]

/** Finding statements: a client's, or by status; drafts first, then newest. */
export const listStatementsInput = z.object({ clientId: z.uuid().optional(), status: z.enum(statementStatuses).optional(), limit: z.number().int().min(1).max(200).optional() })

export const getStatementInput = z.object({ statementId: z.uuid() })

/** A statement as screens and agents read it. */
export interface StatementRecord {
  id: string
  number: number
  clientId: string
  clientName: string
  locationId?: string
  locationName?: string
  asOf: string
  status: StatementStatus
  totals: StatementTotals
  invoiceCount: number
  preparedAt: string
  preparedBy?: string
  sentAt?: string
  sentTo: string[]
  /** Its files are built: the PDF always, the spreadsheet beside it. */
  ready: boolean
  /** The last send's failure, shown with Try again. */
  failure?: string
  cancelReason?: string
}

/** One statement with its invoices, its files' links and the payments that answered it. */
export interface StatementDetail extends StatementRecord {
  sections: StatementSection[]
  files?: { pdf: string; sheet?: string }
  sends: { to: string; round: number; status: 'waiting' | 'sending' | 'sent' | 'failed'; at: string }[]
  payments: { id: string; receivedOn: string; amountCents: Cents; reference?: string }[]
}

/** The spreadsheet's column names, in the statement's language. */
export const statementHeadings: Record<'en' | 'es', StatementHeadings> = {
  en: {
    location: 'Location',
    type: 'Type',
    invoice: 'Invoice',
    number: 'Number',
    date: 'Date',
    due: 'Due',
    total: 'Total',
    paid: 'Paid',
    owed: 'Owed',
    overdue: 'Days overdue',
    reason: 'Reason',
    creditMemo: 'Credit memo',
    reasons: { short: 'Short', damaged: 'Damaged', refused: 'Refused', price: 'Price corrected' },
  },
  es: {
    location: 'Local',
    type: 'Tipo',
    invoice: 'Factura',
    number: 'Número',
    date: 'Fecha',
    due: 'Vence',
    total: 'Total',
    paid: 'Pagado',
    owed: 'Debe',
    overdue: 'Días vencida',
    reason: 'Motivo',
    creditMemo: 'Nota de crédito',
    reasons: { short: 'Faltante', damaged: 'Dañado', refused: 'Rechazado', price: 'Precio corregido' },
  },
}

/** Past this size the PDF goes as a link: Votel's limit is not measured yet (spec section 8). */
export const attachLimitBytes = 10 * 1024 * 1024
/** How long the links in a statement's email open: about three months. */
export const statementLinkSeconds = 90 * 24 * 60 * 60
