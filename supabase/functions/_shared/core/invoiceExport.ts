/**
 * The office's invoice export: the invoices of the orders a search found, one row each, as a
 * spreadsheet opens it (CSV: comma-separated, quoted where needed, a byte-order mark so Excel reads
 * accents). Amounts in dollars with two decimals; no prices of lines. Pure, no I/O.
 */

export interface ExportedInvoice {
  number: string
  /** The invoice's date, ISO. */
  date: string
  deliveryDate: string
  client: string
  location: string
  reference: string
  totalCents: number
  status: 'issued' | 'void'
  /** When it was signed for, ISO; absent when not signed. */
  signedAt?: string
}

export interface ExportHeadings {
  number: string
  date: string
  delivery: string
  client: string
  location: string
  order: string
  total: string
  status: string
  signed: string
  /** The words for each status and for signed or not. */
  issued: string
  void: string
  yes: string
  no: string
}

const cell = (value: string): string => (/[",\n\r]/.test(value) || /^[=+\-@]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

/**
 * The spreadsheet's text. A value starting with = + - or @ is quoted so a spreadsheet never runs it
 * as a formula.
 */
export function invoiceCsv(invoices: readonly ExportedInvoice[], words: ExportHeadings): string {
  const head = [words.number, words.date, words.delivery, words.client, words.location, words.order, words.total, words.status, words.signed]
  const rows = invoices.map((invoice) => [
    invoice.number,
    invoice.date,
    invoice.deliveryDate,
    invoice.client,
    invoice.location,
    invoice.reference,
    (invoice.totalCents / 100).toFixed(2),
    invoice.status === 'void' ? words.void : words.issued,
    invoice.signedAt ? words.yes : words.no,
  ])
  return `﻿${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}

/** A file name safe on every system: "invoices-2026-12-01-to-2026-12-31". */
export const exportName = (from: string | undefined, to: string | undefined, today: string): string =>
  `invoices-${from ?? 'start'}-to-${to ?? today}`
