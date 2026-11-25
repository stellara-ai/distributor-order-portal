import { describe, expect, it } from 'vitest'

import { chooseLayout, HEADING_ROW, paginate, TABLE_BOTTOM, TooManyLinesError } from '../invoiceLayout.ts'

const usual = { partyLines: 3, copyLabel: false }
/** The least room: a full address and a name on each copy. */
const tight = { partyLines: 4, copyLabel: true }
const counts = Array.from({ length: 200 }, (_, index) => index + 1)

/** Baselines of the first and the last line of a full page. */
function baselines(lines: number, needs: { partyLines: number; copyLabel: boolean }) {
  const layout = chooseLayout({ lines, ...needs })
  return { layout, first: layout.firstRow, last: layout.firstRow - (layout.linesPerPage - 1) * layout.row }
}

describe('how the lines share the page', () => {
  it('fits 47 on one page at a size easy to read, whatever the header holds', () => {
    expect(chooseLayout({ lines: 47, ...usual })).toMatchObject({ linesPerPage: 47 })
    expect(chooseLayout({ lines: 47, ...usual }).fontSize).toBeGreaterThanOrEqual(8)
    expect(chooseLayout({ lines: 47, ...tight }).fontSize).toBeGreaterThanOrEqual(7.5)
  })

  it('prints 10-point text while there is room', () => {
    for (const lines of [1, 16, 31]) expect(chooseLayout({ lines, ...usual }).fontSize).toBe(10)
  })

  it('never lets a line reach the table’s heading or the total', () => {
    for (const needs of [usual, tight]) {
      for (const lines of counts) {
        const { layout, first, last } = baselines(lines, needs)
        expect(first + layout.fontSize * 0.72).toBeLessThanOrEqual(layout.tableTop - HEADING_ROW)
        expect(last).toBeGreaterThanOrEqual(TABLE_BOTTOM + 4 - 1e-6)
        expect(layout.fontSize).toBeGreaterThanOrEqual(7 - 1e-6)
      }
    }
  })

  it('shrinks no more than it must: smaller text means a full page', () => {
    const shrunk = counts.filter((lines) => chooseLayout({ lines, ...usual }).row < 14)
    for (const lines of shrunk) expect(baselines(lines, usual).last).toBeCloseTo(TABLE_BOTTOM + 4, 5)
  })

  it('continues on further pages, sharing the lines evenly and in order', () => {
    const lines = Array.from({ length: 100 }, (_, index) => index)
    const pages = paginate(lines, chooseLayout({ lines: 100, ...usual }).linesPerPage)
    expect(pages.map((page) => page.length)).toEqual([50, 50])
    expect(pages.flat()).toEqual(lines)
  })

  it('always has a page, and at most ten', () => {
    expect(paginate([], chooseLayout({ lines: 0, ...usual }).linesPerPage)).toEqual([[]])
    expect(() => chooseLayout({ lines: 1000, ...usual })).toThrow(TooManyLinesError)
  })
})
