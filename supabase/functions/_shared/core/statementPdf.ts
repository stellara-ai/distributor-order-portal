/**
 * The statement's PDF (payments-spec.md, section 8): a summary (the business, the client, the
 * statement's number and day, its terms, each location with its invoices (each credit memo a row under
 * its invoice, taken off its total) and subtotal, what is owed,
 * the credit, what is due, how to pay), then for each location a divider page and each invoice as it
 * was issued, unchanged, in the summary's order. Only the pages the statement adds carry its number
 * and page numbers. Words in the client's document language. Only draws and joins: the caller
 * supplies the data and each invoice's PDF.
 */
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from '@pdfme/pdf-lib'

import { PAGE, MARGIN } from './invoiceLayout.ts'
import { printable, wrapped } from './invoicePdf.ts'
import type { Cents } from './money.ts'
import { type StatementSection, type StatementTotals, statementNumber } from './statements.ts'

export type DocumentLanguage = 'en' | 'es'

export interface StatementDocument {
  language: DocumentLanguage
  business: { name: string; address: string[]; email: string; phone: string }
  client: string
  /** Set on a location's own statement. */
  location?: string
  number: number
  asOf: string
  /** Days; 0 is due on receipt. */
  terms: number
  sections: StatementSection[]
  totals: StatementTotals
  /** Invoices voided since the last statement, and what replaced each, so none goes missing unexplained. */
  voided: { number: string; replacedBy?: string }[]
}

const words = {
  en: {
    statement: 'Statement',
    date: 'Date',
    terms: 'Terms',
    onReceipt: 'Due on receipt',
    days: (days: number) => `${days} days`,
    to: 'To',
    invoice: 'Invoice',
    due: 'Due',
    total: 'Total',
    paid: 'Paid',
    owed: 'Owed',
    late: 'Days late',
    subtotal: 'Subtotal',
    owedAll: 'Total owed',
    overdue: 'Overdue',
    credit: 'Credit',
    amountDue: 'Amount due',
    voided: 'Voided since the last statement',
    replacedBy: (number: string) => `replaced by ${number}`,
    notReplaced: 'not replaced',
    creditMemo: (number: string) => `Credit memo ${number}`,
    reasons: { short: 'Short', damaged: 'Damaged', refused: 'Refused', price: 'Price corrected' },
    pay: (business: string) => `Please pay by check to ${business}.`,
    invoices: (count: number) => (count === 1 ? '1 invoice' : `${count} invoices`),
    page: (number: number, count: number) => `Page ${number} of ${count}`,
    locale: 'en-US',
  },
  es: {
    statement: 'Estado de cuenta',
    date: 'Fecha',
    terms: 'Plazo',
    onReceipt: 'Al recibir',
    days: (days: number) => `${days} días`,
    to: 'Para',
    invoice: 'Factura',
    due: 'Vence',
    total: 'Total',
    paid: 'Pagado',
    owed: 'Debe',
    late: 'Atraso',
    subtotal: 'Subtotal',
    owedAll: 'Total adeudado',
    overdue: 'Vencido',
    credit: 'Saldo a favor',
    amountDue: 'Importe a pagar',
    voided: 'Anuladas desde el último estado de cuenta',
    replacedBy: (number: string) => `reemplazada por ${number}`,
    notReplaced: 'sin reemplazo',
    creditMemo: (number: string) => `Nota de crédito ${number}`,
    reasons: { short: 'Faltante', damaged: 'Dañado', refused: 'Rechazado', price: 'Precio corregido' },
    pay: (business: string) => `Por favor pague con cheque a nombre de ${business}.`,
    invoices: (count: number) => (count === 1 ? '1 factura' : `${count} facturas`),
    page: (number: number, count: number) => `Página ${number} de ${count}`,
    locale: 'es-US',
  },
} as const

const BLACK = rgb(0.1, 0.1, 0.1)
const GREY = rgb(0.4, 0.4, 0.4)
const RULE = rgb(0.8, 0.8, 0.8)
const SHADE = rgb(0.94, 0.94, 0.94)
const RED = rgb(0.7, 0.12, 0.12)

const ROW = 16
const BOTTOM = MARGIN + 30
/** Invoice, date, due, total, paid, owed, days late: the right edge of each numeric column. */
const COLUMNS = { invoice: MARGIN + 6, date: MARGIN + 110, due: MARGIN + 190, total: 380, paid: 450, owed: 520, late: PAGE.width - MARGIN - 6 }

function dollars(cents: Cents, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(cents / 100)
}

function day(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

interface Pen {
  doc: PDFDocument
  page: PDFPage
  y: number
  regular: PDFFont
  bold: PDFFont
  /** The pages this document adds, to number at the end. */
  own: PDFPage[]
}

function text(pen: Pen, value: string, x: number, options: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; right?: boolean } = {}) {
  const font = options.bold ? pen.bold : pen.regular
  const size = options.size ?? 9
  const said = printable(value)
  const width = font.widthOfTextAtSize(said, size)
  pen.page.drawText(said, { x: options.right ? x - width : x, y: pen.y, size, font, color: options.color ?? BLACK })
}

/** At most `most` lines within `width`; the last cut short with "..." when the rest does not fit. */
function fitted(pen: Pen, value: string, size: number, bold: boolean, width: number, most: number): string[] {
  const font = bold ? pen.bold : pen.regular
  const lines = wrapped(value, font, size, width, most)
  const last = lines.length - 1
  if (last < 0 || font.widthOfTextAtSize(lines[last]!, size) <= width) return lines
  let cut = lines[last]!
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}...`, size) > width) cut = cut.slice(0, -1)
  return [...lines.slice(0, last), `${cut.trimEnd()}...`]
}

function newPage(pen: Pen) {
  pen.page = pen.doc.addPage([PAGE.width, PAGE.height])
  pen.own.push(pen.page)
  pen.y = PAGE.height - MARGIN - 10
}

function room(pen: Pen, needed: number, heading?: () => void) {
  if (pen.y - needed >= BOTTOM) return
  newPage(pen)
  heading?.()
}

function tableHead(pen: Pen, said: (typeof words)[DocumentLanguage]) {
  pen.page.drawRectangle({ x: MARGIN, y: pen.y - 4, width: PAGE.width - 2 * MARGIN, height: ROW, color: SHADE })
  text(pen, said.invoice, COLUMNS.invoice, { bold: true })
  text(pen, said.date, COLUMNS.date, { bold: true })
  text(pen, said.due, COLUMNS.due, { bold: true })
  text(pen, said.total, COLUMNS.total, { bold: true, right: true })
  text(pen, said.paid, COLUMNS.paid, { bold: true, right: true })
  text(pen, said.owed, COLUMNS.owed, { bold: true, right: true })
  text(pen, said.late, COLUMNS.late, { bold: true, right: true })
  pen.y -= ROW + 2
}

/** Draws the summary into `doc`, as its first pages. */
function drawSummary(pen: Pen, statement: StatementDocument) {
  const said = words[statement.language]
  const money = (cents: Cents) => dollars(cents, said.locale)
  const right = PAGE.width - MARGIN

  const title = said.statement.toUpperCase()
  const titleWidth = pen.bold.widthOfTextAtSize(title, 16)
  text(pen, fitted(pen, statement.business.name, 16, true, PAGE.width - 2 * MARGIN - titleWidth - 24, 1)[0] ?? '', MARGIN, { size: 16, bold: true })
  text(pen, title, right, { size: 16, bold: true, right: true })
  pen.y -= 16
  const contact = [...statement.business.address, [statement.business.phone, statement.business.email].filter(Boolean).join(' · ')].filter(Boolean)
  const facts = [
    `${statementNumber(statement.number)}`,
    `${said.date}: ${day(statement.asOf, said.locale)}`,
    `${said.terms}: ${statement.terms === 0 ? said.onReceipt : said.days(statement.terms)}`,
  ]
  for (let line = 0; line < Math.max(contact.length, facts.length); line += 1) {
    if (contact[line]) text(pen, contact[line]!, MARGIN, { color: GREY })
    if (facts[line]) text(pen, facts[line]!, right, { right: true, bold: line === 0 })
    pen.y -= 12
  }
  pen.y -= 10
  text(pen, said.to, MARGIN, { color: GREY })
  pen.y -= 13
  for (const said of fitted(pen, statement.location ? `${statement.client} · ${statement.location}` : statement.client, 12, true, PAGE.width - 2 * MARGIN, 2)) {
    text(pen, said, MARGIN, { size: 12, bold: true })
    pen.y -= 15
  }
  pen.y -= 7

  // What is owed, at the top, where it is read first.
  const { totals } = statement
  const boxRows: [string, string, boolean][] = [
    [said.owedAll, money(totals.owedCents), false],
    ...(totals.overdueCents > 0 ? [[said.overdue, money(totals.overdueCents), false] as [string, string, boolean]] : []),
    ...(totals.creditCents > 0 ? [[said.credit, `-${money(totals.creditCents)}`, false] as [string, string, boolean]] : []),
    [said.amountDue, money(totals.dueCents), true],
  ]
  const boxHeight = boxRows.length * 14 + 10
  pen.page.drawRectangle({ x: right - 220, y: pen.y - boxHeight + 12, width: 220, height: boxHeight, borderColor: RULE, borderWidth: 1 })
  for (const [label, value, strong] of boxRows) {
    text(pen, label, right - 212, { bold: strong, color: label === said.overdue ? RED : BLACK })
    text(pen, value, right - 8, { bold: strong, right: true, color: label === said.overdue ? RED : BLACK })
    pen.y -= 14
  }
  pen.y -= 16

  for (const section of statement.sections) {
    room(pen, ROW * 5)
    for (const heading of fitted(pen, `${section.locationName} · ${said.invoices(section.lines.length)}`, 11, true, PAGE.width - 2 * MARGIN, 2)) {
      text(pen, heading, MARGIN, { size: 11, bold: true })
      pen.y -= 14
    }
    pen.y -= 2
    tableHead(pen, said)
    for (const line of section.lines) {
      room(pen, ROW, () => {
        text(pen, fitted(pen, section.locationName, 9, true, PAGE.width - 2 * MARGIN, 1)[0] ?? '', MARGIN, { bold: true })
        pen.y -= 14
        tableHead(pen, said)
      })
      const late = line.daysOverdue > 0
      text(pen, fitted(pen, line.number, 9, false, COLUMNS.date - COLUMNS.invoice - 6, 1)[0] ?? '', COLUMNS.invoice)
      text(pen, day(line.date, said.locale), COLUMNS.date)
      text(pen, day(line.dueOn, said.locale), COLUMNS.due)
      text(pen, money(line.totalCents), COLUMNS.total, { right: true })
      text(pen, money(line.paidCents), COLUMNS.paid, { right: true })
      text(pen, money(line.owedCents), COLUMNS.owed, { right: true, bold: true })
      text(pen, late ? String(line.daysOverdue) : '', COLUMNS.late, { right: true, color: RED })
      pen.y -= ROW
      // Each credit memo under its invoice, its amount taken off the total, so the row adds up to what is owed.
      for (const credit of line.credits ?? []) {
        room(pen, ROW, () => {
          text(pen, fitted(pen, section.locationName, 9, true, PAGE.width - 2 * MARGIN, 1)[0] ?? '', MARGIN, { bold: true })
          pen.y -= 14
          tableHead(pen, said)
        })
        text(pen, fitted(pen, said.creditMemo(credit.number), 9, false, COLUMNS.date - COLUMNS.invoice - 2, 1)[0] ?? '', COLUMNS.invoice + 4, { color: GREY })
        text(pen, day(credit.date, said.locale), COLUMNS.date, { color: GREY })
        text(pen, fitted(pen, credit.reasons.map((reason) => said.reasons[reason]).join(', '), 9, false, COLUMNS.total - 60 - COLUMNS.due, 1)[0] ?? '', COLUMNS.due, { color: GREY })
        text(pen, money(-credit.cents), COLUMNS.total, { right: true, color: GREY })
        pen.y -= ROW
      }
    }
    pen.page.drawLine({ start: { x: COLUMNS.total - 60, y: pen.y + ROW - 4 }, end: { x: right, y: pen.y + ROW - 4 }, thickness: 0.5, color: RULE })
    text(pen, said.subtotal, COLUMNS.paid, { right: true, bold: true })
    text(pen, money(section.owedCents), COLUMNS.owed, { right: true, bold: true })
    pen.y -= ROW + 10
  }

  if (statement.voided.length > 0) {
    room(pen, ROW * 2 + 12)
    text(pen, said.voided, MARGIN, { bold: true })
    pen.y -= 14
    for (const gone of statement.voided) {
      room(pen, ROW)
      text(pen, `${gone.number}: ${gone.replacedBy ? said.replacedBy(gone.replacedBy) : said.notReplaced}`, MARGIN + 6, { color: GREY })
      pen.y -= 13
    }
    pen.y -= 8
  }

  room(pen, 30)
  for (const pay of fitted(pen, said.pay(statement.business.name), 10, true, PAGE.width - 2 * MARGIN, 2)) {
    text(pen, pay, MARGIN, { size: 10, bold: true })
    pen.y -= 13
  }
}

/** A location's divider: its name and what it owes. */
function drawDivider(pen: Pen, section: StatementSection, language: DocumentLanguage) {
  const said = words[language]
  newPage(pen)
  pen.y = PAGE.height / 2 + 40
  for (const name of fitted(pen, section.locationName, 20, true, PAGE.width - 2 * MARGIN, 3)) {
    text(pen, name, PAGE.width / 2 - pen.bold.widthOfTextAtSize(name, 20) / 2, { size: 20, bold: true })
    pen.y -= 26
  }
  const line = `${said.invoices(section.lines.length)} · ${said.owed}: ${dollars(section.owedCents, said.locale)}`
  text(pen, line, PAGE.width / 2 - pen.regular.widthOfTextAtSize(printable(line), 12) / 2, { size: 12, color: GREY })
}

/**
 * The whole statement: the summary, then each location's divider and its invoices' PDFs, as given
 * (one per invoice, in the summary's order; a missing one is left out, the summary still lists it).
 */
export async function drawStatement(statement: StatementDocument, invoicePdfs: ReadonlyMap<string, Uint8Array>): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`${words[statement.language].statement} ${statementNumber(statement.number)}`)
  const pen: Pen = { doc, page: doc.addPage([PAGE.width, PAGE.height]), y: PAGE.height - MARGIN - 10, regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), own: [] }
  pen.own.push(pen.page)
  drawSummary(pen, statement)

  for (const section of statement.sections) {
    drawDivider(pen, section, statement.language)
    for (const line of section.lines) {
      const bytes = invoicePdfs.get(line.invoiceId)
      if (!bytes) continue
      const invoice = await PDFDocument.load(bytes)
      const pages = await doc.copyPages(invoice, invoice.getPageIndices())
      for (const page of pages) doc.addPage(page)
    }
  }

  const count = doc.getPageCount()
  const stamp = `${statementNumber(statement.number)}`
  for (const page of pen.own) {
    const number = doc.getPages().indexOf(page) + 1
    const said = `${stamp} · ${words[statement.language].page(number, count)}`
    page.drawText(said, { x: PAGE.width - MARGIN - pen.regular.widthOfTextAtSize(said, 8), y: MARGIN - 12, size: 8, font: pen.regular, color: GREY })
  }
  return doc.save()
}
