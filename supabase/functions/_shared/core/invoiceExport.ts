/**
 * The office's exports: the invoices of the orders a view shows, one row each, or the orders
 * themselves, one row each, as a spreadsheet opens them (CSV: comma-separated, quoted where needed, a byte-order mark so Excel reads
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
  /** Where it stands with money, for the office's sheet; absent for a void invoice. */
  payment?: { paidCents: number; owedCents: number; dueOn: string; daysOverdue: number }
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
  /** The office's sheet also says what each invoice was paid, owes, when it is due and how many days overdue. */
  payments?: { paid: string; owed: string; due: string; overdue: string }
}

const cell = (value: string): string => (/[",\n\r]/.test(value) || /^[=+\-@]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

/**
 * The spreadsheet's text. A value starting with = + - or @ is quoted so a spreadsheet never runs it
 * as a formula.
 */
export function invoiceCsv(invoices: readonly ExportedInvoice[], words: ExportHeadings): string {
  const money = words.payments
  const head = [words.number, words.date, words.delivery, words.client, words.location, words.order, words.total, words.status, words.signed, ...(money ? [money.paid, money.owed, money.due, money.overdue] : [])]
  const paymentCells = ({ payment }: ExportedInvoice): string[] =>
    !money ? [] : payment ? [(payment.paidCents / 100).toFixed(2), (payment.owedCents / 100).toFixed(2), payment.dueOn, String(payment.daysOverdue)] : ['', '', '', '']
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
    ...paymentCells(invoice),
  ])
  return `﻿${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}

/** A file name safe on every system: "invoices-2026-12-01-to-2026-12-31", "orders-start-to-2026-12-04". */
export const exportName = (from: string | undefined, to: string | undefined, today: string, what: 'invoices' | 'orders' = 'invoices'): string =>
  `${what}-${from ?? 'start'}-to-${to ?? today}`

/** A file name for a view that is not a range of days: "orders-ready-2026-12-04". */
export const viewExportName = (view: 'ready' | 'review' | 'invoiced' | 'unpaid' | 'upcoming' | 'past', today: string, what: 'invoices' | 'orders'): string => `${what}-${view}-${today}`

export interface ExportedOrder {
  reference: string
  /** The day it was sent, in the business's time zone. */
  sentDay: string
  deliveryDate: string
  client: string
  location: string
  status: 'sent' | 'confirmed' | 'delivered' | 'canceled'
  /** Its issued invoice's number; absent when none is issued. */
  invoiceNumber?: string
  /** Lines ordered, a quantity above zero. */
  products: number
  /** What its priced lines come to; unpriced lines are never estimated. */
  totalCents: number
  /** Lines still without a price. */
  unpriced: number
  sentBy: string
}

export interface OrderHeadings {
  order: string
  sent: string
  delivery: string
  client: string
  location: string
  status: string
  invoice: string
  products: string
  total: string
  unpriced: string
  sentBy: string
  /** The words for each status, as the office's screens say them. */
  statuses: Record<ExportedOrder['status'], string>
}

/** The orders spreadsheet: one row per order, in the order given. Safe from formulas as the invoices one is. */
export function orderCsv(orders: readonly ExportedOrder[], words: OrderHeadings): string {
  const head = [words.order, words.sent, words.delivery, words.client, words.location, words.status, words.invoice, words.products, words.total, words.unpriced, words.sentBy]
  const rows = orders.map((order) => [
    order.reference,
    order.sentDay,
    order.deliveryDate,
    order.client,
    order.location,
    words.statuses[order.status],
    order.invoiceNumber ?? '',
    String(order.products),
    (order.totalCents / 100).toFixed(2),
    String(order.unpriced),
    order.sentBy,
  ])
  return `\uFEFF${[head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}
