/**
 * How an invoice's lines share a letter-size page, in points (1/72 inch; letter is 612 by 792).
 * Up to 31 lines print at the normal size. Longer invoices shorten the Bill To and Ship To
 * boxes and tighten the rows to stay on one page, up to 47 lines. Beyond that they continue
 * on further pages at the tightest size. Pure, no I/O.
 */

export const PAGE = { width: 612, height: 792 } as const
export const MARGIN = 36
export const TOP = PAGE.height - MARGIN
export const PARTIES_TOP = TOP - 132
/** The row with the signature and the total. */
export const FOOTER_ROW = 66
export const TABLE_BOTTOM = MARGIN + 18 + FOOTER_ROW

const NORMAL = { partyHeight: 84, row: 12, fontSize: 9 }
/** The tightest: still legible on paper. */
const COMPACT = { partyHeight: 66, row: 8.4, fontSize: 7 }

/** Bounds the time it takes to draw one copy. */
export const MAX_PAGES = 10

export interface InvoiceLayout {
  compact: boolean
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

function tableTop(partyHeight: number): number {
  return PARTIES_TOP - partyHeight - 14
}

/** From the first line's baseline down to just above the signature and total. */
function rowSpace(partyHeight: number): number {
  return tableTop(partyHeight) - 31 - (TABLE_BOTTOM + 4)
}

function capacity(partyHeight: number, row: number): number {
  return Math.floor(rowSpace(partyHeight) / row + 1e-9) + 1
}

/** Lines that fit on one page at the normal size. */
export const NORMAL_LINES = capacity(NORMAL.partyHeight, NORMAL.row)
/** Lines that fit on one page at the tightest size. */
export const COMPACT_LINES = capacity(COMPACT.partyHeight, COMPACT.row)

function layoutOf(partyHeight: number, row: number): InvoiceLayout {
  const top = tableTop(partyHeight)
  const shrink = ((row - COMPACT.row) * (NORMAL.fontSize - COMPACT.fontSize)) / (NORMAL.row - COMPACT.row)
  return {
    compact: partyHeight < NORMAL.partyHeight,
    partyHeight,
    tableTop: top,
    firstRow: top - 31,
    row,
    // The text shrinks with the row.
    fontSize: Math.max(COMPACT.fontSize, Math.min(NORMAL.fontSize, COMPACT.fontSize + shrink)),
    linesPerPage: capacity(partyHeight, row),
  }
}

/** The largest size at which this many lines stay on one page, or the tightest when they cannot. */
export function chooseLayout(lineCount: number): InvoiceLayout {
  if (lineCount <= NORMAL_LINES) return layoutOf(NORMAL.partyHeight, NORMAL.row)
  if (lineCount > COMPACT_LINES) return layoutOf(COMPACT.partyHeight, COMPACT.row)
  const row = rowSpace(COMPACT.partyHeight) / (lineCount - 1)
  return layoutOf(COMPACT.partyHeight, Math.min(NORMAL.row, Math.max(COMPACT.row, row)))
}

/** The lines of each page, at least one page. Throws when there are more than MAX_PAGES. */
export function paginate<T>(lines: readonly T[], perPage: number): T[][] {
  const pages: T[][] = []
  for (let at = 0; at < lines.length; at += perPage) pages.push(lines.slice(at, at + perPage))
  if (pages.length > MAX_PAGES) throw new TooManyLinesError(lines.length)
  return pages.length > 0 ? pages : [[]]
}
