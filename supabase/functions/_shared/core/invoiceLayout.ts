/**
 * How an invoice's lines share a letter-size page, in points (1/72 inch; letter is 612 by 792).
 * The lines get all the height the header, the addresses and the total leave, and print as
 * large as fits: 10-point text while there is room, down to 7 points before they continue on
 * a further page. Pages share the lines evenly. Pure, no I/O.
 */

export const PAGE = { width: 612, height: 792 } as const
export const MARGIN = 36
export const TOP = PAGE.height - MARGIN
/** The row with the signature and the total. */
export const FOOTER_ROW = 42
export const TABLE_BOTTOM = MARGIN + FOOTER_ROW
/** The table's own heading. */
export const HEADING_ROW = 18

const HEADER = 72
/** The copy's name takes a line of its own, under the dates. */
const COPY_LABEL = 14
const GAP = 10
/** From the top of an address box to its first line, and between its lines. */
export const PARTY_FIRST = 29
export const PARTY_STEP = 12
/** A name and three lines of address. */
export const MAX_PARTY_LINES = 4

const LARGEST = { row: 14, fontSize: 10 }
/** Still legible on paper. */
const SMALLEST = { row: 8.4, fontSize: 7 }

/** Bounds the time it takes to draw one copy. */
export const MAX_PAGES = 10

export interface InvoiceLayout {
  partiesTop: number
  partyHeight: number
  tableTop: number
  /** The first line's baseline. */
  firstRow: number
  row: number
  fontSize: number
  linesPerPage: number
}

export class TooManyLinesError extends Error {
  constructor(readonly lines: number) {
    super(`An invoice of ${lines} lines does not fit on ${MAX_PAGES} pages.`)
    this.name = 'TooManyLinesError'
  }
}

export interface LayoutNeeds {
  lines: number
  /** Lines in the longer of the two addresses, its name included. */
  partyLines: number
  copyLabel: boolean
}

/** Throws TooManyLinesError when the lines do not fit on MAX_PAGES. */
export function chooseLayout({ lines, partyLines, copyLabel }: LayoutNeeds): InvoiceLayout {
  const partiesTop = TOP - HEADER - (copyLabel ? COPY_LABEL : 0) - GAP
  const partyHeight = PARTY_FIRST + (Math.min(MAX_PARTY_LINES, Math.max(2, partyLines)) - 1) * PARTY_STEP + 7
  const tableTop = partiesTop - partyHeight - GAP
  // Each line takes one row above its baseline; the last one's descenders need a little more.
  const room = tableTop - HEADING_ROW - TABLE_BOTTOM - 4
  const pages = Math.max(1, Math.ceil(lines / Math.floor(room / SMALLEST.row)))
  if (pages > MAX_PAGES) throw new TooManyLinesError(lines)
  const linesPerPage = Math.max(1, Math.ceil(lines / pages))
  const row = Math.min(LARGEST.row, room / linesPerPage)
  const size = (row - SMALLEST.row) / (LARGEST.row - SMALLEST.row)
  return {
    partiesTop,
    partyHeight,
    tableTop,
    firstRow: tableTop - HEADING_ROW - row,
    row,
    fontSize: SMALLEST.fontSize + size * (LARGEST.fontSize - SMALLEST.fontSize),
    linesPerPage,
  }
}

/** The lines of each page, at least one page. */
export function paginate<T>(lines: readonly T[], perPage: number): T[][] {
  const pages: T[][] = []
  for (let at = 0; at < lines.length; at += perPage) pages.push(lines.slice(at, at + perPage))
  return pages.length > 0 ? pages : [[]]
}
