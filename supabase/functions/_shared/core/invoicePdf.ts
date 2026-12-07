/**
 * Draws an invoice as a letter-size PDF: the business, the title with its dates and
 * number, Bill To and Ship To, the lines, and the total beside the delivery signature.
 * Two copies, one after the other. Adapted from the proof of concept, which matched the
 * first business's own invoices. Only draws: the caller supplies the data and the images.
 *
 * Edge Functions map `@pdfme/pdf-lib` to esm.sh in their deno.json: through `npm:` the
 * library does not start there (proof of concept, 2026-11-17).
 */

import { degrees, PDFDocument, type PDFFont, type PDFImage, type PDFPage, rgb, StandardFonts } from '@pdfme/pdf-lib'

import {
  chooseLayout,
  FOOTER_ROW,
  HEADING_ROW,
  type InvoiceLayout,
  MARGIN,
  MAX_PARTY_LINES,
  PAGE,
  paginate,
  PARTY_FIRST,
  PARTY_STEP,
  TABLE_BOTTOM,
  TOP,
} from './invoiceLayout.ts'
import { invoiceFileName } from './invoiceFileName.ts'
import type { ColumnId, InvoiceOptions } from './invoiceOptions.ts'
import { type Cents, formatCents, lineAmount, sumCents, type Thousandths } from './money.ts'
import { formatPhone } from './phone.ts'
import type { IsoDate } from './ordering.ts'

type Color = ReturnType<typeof rgb>

export interface InvoiceLine {
  itemCode: string
  description: string
  unit: string
  quantity: Thousandths
  unitPrice: Cents
}

export interface InvoiceParty {
  name: string
  /** One line of the address each. */
  address: string[]
}

/** A PNG or JPG. */
export interface InvoiceImage {
  bytes: Uint8Array
  type: 'png' | 'jpg'
}

/** The recorded delivery, beside its signature. */
export interface InvoiceDelivery {
  date: IsoDate
  signerName?: string
  signature?: InvoiceImage
  signedOnPaper?: boolean
  /** Signed by the client before anything arrived. */
  early?: boolean
  /** A short note, such as "Received, not checked". */
  note?: string
  /** What the person signing added, printed under the box. */
  comment?: string
}

export interface InvoiceDocument {
  options: InvoiceOptions
  business: InvoiceParty & {
    email: string
    phone: string
    /** Six-digit hex codes; anything else prints in near-black on white. */
    primaryColor?: string
    onPrimaryColor?: string
    logo?: InvoiceImage
  }
  number: string
  /** Above 1 once it is revised under the same number. */
  revision?: number
  date: IsoDate
  shipDate?: IsoDate
  billTo: InvoiceParty
  shipTo: InvoiceParty
  lines: InvoiceLine[]
  /** Absent until it is delivered: the space stays blank to sign by hand. */
  delivery?: InvoiceDelivery
  /** The number of the voided invoice this one replaces. */
  replaces?: string
  /** Voided: the copy kept to show is stamped VOID, with why. */
  voided?: { reason: string }
}

// Documents are in English; a document language per client comes with the client's settings.
const words = {
  invoice: 'Invoice',
  date: 'Date',
  shipDate: 'Ship Date',
  number: 'Invoice #',
  billTo: 'Bill To',
  shipTo: 'Ship To',
  receivedBy: 'Received by',
  signedOnPaper: 'Signed on paper copy',
  comment: 'Comment:',
  delivered: (date: string) => `Delivered ${date}`,
  total: 'Total',
  continued: 'Continued on next page',
  page: (number: number, count: number) => `Page ${number} of ${count}`,
  revised: (revision: number) => `REVISED · Version ${revision}`,
  replaces: (number: string) => `Replaces invoice ${number}`,
  void: 'VOID',
  voidReason: (reason: string) => `Void: ${reason}`,
}
const locale = 'en-US'

const BLACK = rgb(0.1, 0.1, 0.1)
const GREY = rgb(0.4, 0.4, 0.4)
const BORDER = rgb(0.25, 0.25, 0.25)
const RULE = rgb(0.8, 0.8, 0.8)
const SHADE = rgb(0.94, 0.94, 0.94)
const HEADING_GREY = rgb(0.85, 0.85, 0.85)
const WHITE = rgb(1, 1, 1)
const VOID_RED = rgb(0.78, 0.12, 0.12)

const plainAmount = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const plainQuantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 })

/** "39.98": the table leaves the currency to the total. */
export function tableAmount(cents: Cents): string {
  return plainAmount.format(cents / 100)
}

/** "3", "0.5" or "12.375". */
export function tableQuantity(quantity: Thousandths): string {
  return plainQuantity.format(quantity / 1000)
}

/** "2026-11-06" as "11/6/2026". */
export function documentDate(date: IsoDate): string {
  const [year, month, day] = date.split('-').map(Number)
  return `${month}/${day}/${year}`
}

export function invoiceTotal(lines: readonly InvoiceLine[]): Cents {
  return sumCents(lines.map((line) => lineAmount(line.unitPrice, line.quantity)))
}

/** The standard PDF fonts cover Western European text. Anything else prints as a question mark instead of failing. */
export function printable(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu, '?')
}

function parseColor(hex: string | undefined): Color | undefined {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '')
  if (!match) return undefined
  const [red = 0, green = 0, blue = 0] = match.slice(1).map((part) => parseInt(part, 16) / 255)
  return rgb(red, green, blue)
}

interface Fonts {
  regular: PDFFont
  bold: PDFFont
}

interface TextOptions {
  color?: Color
  align?: 'left' | 'right' | 'center'
  maxWidth?: number
  /** Shrinks down to this size before it is cut short. */
  minSize?: number
}

/** One line of text. Too long for its space, it shrinks as far as it may and is then cut short. */
function drawText(page: PDFPage, value: string, x: number, y: number, font: PDFFont, size: number, options: TextOptions = {}) {
  const { color = BLACK, align = 'left', maxWidth = Infinity, minSize = size } = options
  let shown = printable(value)
  let fitted = size
  const width = () => font.widthOfTextAtSize(shown, fitted)
  if (width() > maxWidth) fitted = Math.max(minSize, (size * maxWidth) / width())
  if (width() > maxWidth) {
    let kept = shown
    while (kept.length > 1 && width() > maxWidth) {
      kept = kept.slice(0, -1)
      shown = `${kept.trimEnd()}…`
    }
  }
  const left = align === 'right' ? x - width() : align === 'center' ? x - width() / 2 : x
  page.drawText(shown, { x: left, y, size: fitted, font, color })
}

function drawBox(page: PDFPage, x: number, y: number, width: number, height: number, fill?: Color) {
  page.drawRectangle({ x, y, width, height, borderColor: BORDER, borderWidth: 0.75, color: fill })
}

function drawLine(page: PDFPage, from: [number, number], to: [number, number], thickness = 0.75, color = BORDER) {
  page.drawLine({ start: { x: from[0], y: from[1] }, end: { x: to[0], y: to[1] }, thickness, color })
}

/** Lines of at most `maxWidth`, broken between words; past `most` lines, the last is cut short. */
export function wrapped(value: string, font: PDFFont, size: number, maxWidth: number, most: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of printable(value).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (line && font.widthOfTextAtSize(next, size) > maxWidth) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  if (lines.length <= most) return lines
  return [...lines.slice(0, most - 1), `${lines.slice(most - 1).join(' ')}`]
}

/** Draws it as large as fits and returns its width. */
function drawImage(page: PDFPage, image: PDFImage, x: number, y: number, maxWidth: number, maxHeight: number, from: 'top' | 'bottom'): number {
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height)
  const width = image.width * scale
  const height = image.height * scale
  page.drawImage(image, { x, y: from === 'top' ? y - height : y, width, height })
  return width
}

interface Column {
  heading: string
  /** Absent takes what is left. */
  width?: number
  align: 'left' | 'right'
  value: (line: InvoiceLine) => string
}

const columnSpecs: Record<ColumnId, Column> = {
  quantity: { heading: 'Quantity', width: 58, align: 'right', value: (line) => tableQuantity(line.quantity) },
  itemCode: { heading: 'Item Code', width: 70, align: 'left', value: (line) => line.itemCode },
  description: { heading: 'Description', align: 'left', value: (line) => line.description },
  unit: { heading: 'Unit', width: 72, align: 'left', value: (line) => line.unit },
  priceEach: { heading: 'Price Each', width: 80, align: 'right', value: (line) => tableAmount(line.unitPrice) },
  amount: { heading: 'Amount', width: 80, align: 'right', value: (line) => tableAmount(lineAmount(line.unitPrice, line.quantity)) },
}

type PlacedColumn = Column & { left: number; right: number }

function placeColumns(ids: readonly ColumnId[], left: number, right: number): PlacedColumn[] {
  const fixed = ids.reduce((sum, id) => sum + (columnSpecs[id].width ?? 0), 0)
  let at = left
  return ids.map((id) => {
    const spec = { ...columnSpecs[id] }
    // Two products may share a name and differ only in unit, so the unit is always said somewhere.
    if (id === 'description' && !ids.includes('unit')) {
      spec.value = (line) => (line.unit === '' ? line.description : `${line.description}, ${line.unit}`)
    }
    const placed = { ...spec, left: at, right: at + (spec.width ?? right - left - fixed) }
    at = placed.right
    return placed
  })
}

interface Palette {
  accent: Color
  headingFill: Color
  headingText: Color
}

function paletteOf({ options, business }: InvoiceDocument): Palette {
  const primary = parseColor(business.primaryColor)
  if (options.colorMode === 'blackAndWhite' || !primary) return { accent: BLACK, headingFill: HEADING_GREY, headingText: BLACK }
  return { accent: primary, headingFill: primary, headingText: parseColor(business.onPrimaryColor) ?? WHITE }
}

interface PageContext {
  invoice: InvoiceDocument
  layout: InvoiceLayout
  fonts: Fonts
  palette: Palette
  logo?: PDFImage
  signature?: PDFImage
  copyLabel: string
  pageNumber: number
  pageCount: number
}

const LEFT = MARGIN
const RIGHT = PAGE.width - MARGIN

function drawBusiness(page: PDFPage, { invoice: { options, business }, fonts, logo }: PageContext) {
  // The logo stands beside the contact lines, so it takes no height from the items.
  const x = logo ? LEFT + drawImage(page, logo, LEFT, TOP, 120, 60, 'top') + 12 : LEFT
  const maxWidth = 280 - (x - LEFT)
  const contact = [
    ...(options.showName ? [business.name] : []),
    ...(options.showAddress ? business.address.slice(0, 2) : []),
    ...(options.showEmail ? [business.email] : []),
    ...(options.showPhone ? [formatPhone(business.phone)] : []),
  ].filter((line) => line.trim() !== '')
  contact.forEach((line, index) => {
    const bold = index === 0 && options.showName
    drawText(page, line, x, TOP - 10 - index * 12.5, bold ? fonts.bold : fonts.regular, bold ? 11 : 10, { maxWidth, minSize: 7 })
  })
}

function drawTitle(page: PDFPage, { invoice, fonts, palette, copyLabel }: PageContext) {
  const { options } = invoice
  drawText(page, words.invoice, RIGHT, TOP - 20, fonts.bold, 24, { color: palette.accent, align: 'right' })
  // What this copy is, beside the title: a revision, or the invoice it replaces.
  const mark = (invoice.revision ?? 1) > 1 ? words.revised(invoice.revision ?? 1) : invoice.replaces ? words.replaces(invoice.replaces) : undefined
  if (mark) {
    const titleWidth = fonts.bold.widthOfTextAtSize(words.invoice, 24)
    drawText(page, mark, RIGHT - titleWidth - 12, TOP - 19, fonts.bold, 10, { color: palette.accent, align: 'right', maxWidth: 200, minSize: 7 })
  }
  const cells: [string, string][] = [
    ...(options.showDate ? [[words.date, documentDate(invoice.date)] as [string, string]] : []),
    ...(options.showShipDate && invoice.shipDate ? [[words.shipDate, documentDate(invoice.shipDate)] as [string, string]] : []),
    [words.number, invoice.number],
  ]
  const width = 78
  const left = RIGHT - width * cells.length
  drawBox(page, left, TOP - 72, width * cells.length, 36)
  drawBox(page, left, TOP - 54, width * cells.length, 18, SHADE)
  cells.forEach(([heading, value], index) => {
    const start = left + width * index
    if (index > 0) drawLine(page, [start, TOP - 36], [start, TOP - 72])
    drawText(page, heading, start + width / 2, TOP - 49, fonts.regular, 9, { align: 'center' })
    drawText(page, value, start + width / 2, TOP - 67, fonts.regular, 9, { align: 'center', maxWidth: width - 8, minSize: 6 })
  })
  if (options.showCopyLabels) {
    drawText(page, copyLabel.toUpperCase(), RIGHT, TOP - 84, fonts.bold, 8, { color: palette.accent, align: 'right', maxWidth: 270 })
  }
}

function partyLines({ name, address }: InvoiceParty): string[] {
  return [name, ...address].filter((line) => line.trim() !== '').slice(0, MAX_PARTY_LINES)
}

function drawParty(page: PDFPage, { fonts, layout }: PageContext, title: string, party: InvoiceParty, x: number, width: number) {
  const top = layout.partiesTop
  drawBox(page, x, top - layout.partyHeight, width, layout.partyHeight)
  drawBox(page, x, top - 16, width, 16, SHADE)
  drawText(page, title, x + 6, top - 12, fonts.bold, 9)
  partyLines(party).forEach((line, index) => {
    const y = top - PARTY_FIRST - index * PARTY_STEP
    drawText(page, line, x + 6, y, index === 0 ? fonts.bold : fonts.regular, 9, { maxWidth: width - 12, minSize: 6 })
  })
}

function drawTable(page: PDFPage, { invoice, fonts, palette, layout }: PageContext, lines: readonly InvoiceLine[]) {
  const columns = placeColumns(invoice.options.columns, LEFT, RIGHT)
  const { tableLines } = invoice.options
  drawBox(page, LEFT, TABLE_BOTTOM, RIGHT - LEFT, layout.tableTop - TABLE_BOTTOM)
  page.drawRectangle({ x: LEFT, y: layout.tableTop - HEADING_ROW, width: RIGHT - LEFT, height: HEADING_ROW, color: palette.headingFill })
  for (const { heading, left, right } of columns) {
    drawText(page, heading, (left + right) / 2, layout.tableTop - 13, fonts.bold, 9, { color: palette.headingText, align: 'center', maxWidth: right - left - 6 })
  }
  if (tableLines !== 'none') {
    for (const { left } of columns.slice(1)) drawLine(page, [left, layout.tableTop], [left, TABLE_BOTTOM])
  }
  lines.forEach((line, index) => {
    const y = layout.firstRow - index * layout.row
    for (const { align, left, right, value } of columns) {
      drawText(page, value(line), align === 'right' ? right - 5 : left + 5, y, fonts.regular, layout.fontSize, {
        align,
        maxWidth: right - left - 10,
        minSize: 5.5,
      })
    }
    if (tableLines === 'grid') {
      // Halfway between this row's descenders and the next row's capitals.
      const rule = y - (layout.row - layout.fontSize * 0.7) / 2
      drawLine(page, [LEFT, rule], [RIGHT, rule], 0.5, RULE)
    }
  })
}

function drawBottomRow(page: PDFPage, context: PageContext) {
  const { invoice, fonts, palette, signature, pageNumber, pageCount } = context
  const bottom = TABLE_BOTTOM - FOOTER_ROW
  drawBox(page, LEFT, bottom, RIGHT - LEFT, FOOTER_ROW)
  if (pageNumber < pageCount) {
    drawText(page, words.continued, (LEFT + RIGHT) / 2, bottom + FOOTER_ROW / 2 - 4, fonts.regular, 10, { color: GREY, align: 'center' })
    return
  }

  const divider = RIGHT - 160
  drawLine(page, [divider, TABLE_BOTTOM], [divider, bottom])
  drawText(page, words.receivedBy, LEFT + 6, TABLE_BOTTOM - 11, fonts.regular, 8, { color: GREY })
  const { delivery } = invoice
  if (signature) drawImage(page, signature, LEFT + 62, bottom + 3, 180, FOOTER_ROW - 6, 'bottom')
  else if (delivery?.signedOnPaper) drawText(page, words.signedOnPaper, LEFT + 70, bottom + FOOTER_ROW / 2 - 3, fonts.regular, 9, { color: GREY })
  if (delivery) {
    const x = LEFT + 250
    const maxWidth = divider - x - 6
    let y = TABLE_BOTTOM - 13
    if (delivery.signerName) {
      drawText(page, delivery.signerName, x, y, fonts.bold, 9, { maxWidth, minSize: 6 })
      y -= 12
    }
    drawText(page, words.delivered(documentDate(delivery.date)), x, y, fonts.regular, 8, { maxWidth })
    if (delivery.note) drawText(page, delivery.note, x, y - 11, fonts.regular, 7.5, { color: GREY, maxWidth, minSize: 6 })
    // Under the box, beside the page number; never on a voided copy, whose reason sits there.
    if (delivery.comment && !invoice.voided) {
      const width = RIGHT - LEFT - 80
      wrapped(`${words.comment} ${delivery.comment}`, fonts.regular, 7, width, 3).forEach((line, index) => drawText(page, line, LEFT, bottom - 10 - index * 8.5, fonts.regular, 7, { maxWidth: width }))
    }
  }
  drawText(page, words.total, divider + 12, bottom + FOOTER_ROW / 2 - 5, fonts.bold, 15)
  drawText(page, formatCents(invoiceTotal(invoice.lines), locale), RIGHT - 6, bottom + FOOTER_ROW / 2 - 5, fonts.bold, 12, {
    color: palette.accent,
    align: 'right',
    maxWidth: 90,
    minSize: 7,
  })
}

/** Across the page, so no copy of a voided invoice can pass for one that counts; why, at the top. */
function drawVoid(page: PDFPage, { fonts }: PageContext, reason: string) {
  const size = 150
  const width = fonts.bold.widthOfTextAtSize(words.void, size)
  const angle = 35
  const radians = (angle * Math.PI) / 180
  const x = PAGE.width / 2 - (Math.cos(radians) * width) / 2 + (Math.sin(radians) * size * 0.35)
  const y = PAGE.height / 2 - (Math.sin(radians) * width) / 2 - (Math.cos(radians) * size * 0.35)
  page.drawText(words.void, { x, y, size, font: fonts.bold, color: VOID_RED, opacity: 0.22, rotate: degrees(angle) })
  drawText(page, words.voidReason(reason), LEFT, MARGIN - 13, fonts.bold, 9, { color: VOID_RED, maxWidth: RIGHT - LEFT - 80, minSize: 6 })
}

function drawPage(page: PDFPage, context: PageContext, lines: readonly InvoiceLine[]) {
  const { invoice, fonts, pageNumber, pageCount } = context
  drawBusiness(page, context)
  drawTitle(page, context)
  const width = (RIGHT - LEFT - 24) / 2
  drawParty(page, context, words.billTo, invoice.billTo, LEFT, width)
  drawParty(page, context, words.shipTo, invoice.shipTo, LEFT + width + 24, width)
  drawTable(page, context, lines)
  drawBottomRow(page, context)
  if (invoice.options.showPageNumbers && pageCount > 1) {
    drawText(page, words.page(pageNumber, pageCount), RIGHT, MARGIN - 13, fonts.regular, 8, { color: GREY, align: 'right' })
  }
  if (invoice.voided) drawVoid(page, context, invoice.voided.reason)
}

function embed(pdf: PDFDocument, image: InvoiceImage | undefined): Promise<PDFImage | undefined> {
  if (!image) return Promise.resolve(undefined)
  return image.type === 'png' ? pdf.embedPng(image.bytes) : pdf.embedJpg(image.bytes)
}

/** Throws TooManyLinesError when the lines do not fit. */
export async function drawInvoice(invoice: InvoiceDocument): Promise<Uint8Array> {
  const layout = chooseLayout({
    lines: invoice.lines.length,
    partyLines: Math.max(partyLines(invoice.billTo).length, partyLines(invoice.shipTo).length),
    copyLabel: invoice.options.showCopyLabels,
  })
  const pages = paginate(invoice.lines, layout.linesPerPage)
  const pdf = await PDFDocument.create()
  // What a browser offers as the file's name.
  pdf.setTitle(printable(invoiceFileName(invoice).replace(/\.pdf$/, '')), { showInWindowTitleBar: true })
  pdf.setProducer(printable(invoice.business.name))

  const shared = {
    invoice,
    layout,
    fonts: { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) },
    palette: paletteOf(invoice),
    logo: await embed(pdf, invoice.business.logo),
    signature: await embed(pdf, invoice.delivery?.signature),
    pageCount: pages.length,
  }
  for (const copyLabel of invoice.options.copyLabels) {
    pages.forEach((lines, index) => {
      drawPage(pdf.addPage([PAGE.width, PAGE.height]), { ...shared, copyLabel, pageNumber: index + 1 }, lines)
    })
  }
  return pdf.save()
}
