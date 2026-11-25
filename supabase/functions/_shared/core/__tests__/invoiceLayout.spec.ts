import { describe, expect, it } from 'vitest'

import { chooseLayout, COMPACT_LINES, NORMAL_LINES, paginate, TABLE_BOTTOM, TooManyLinesError } from '../invoiceLayout.ts'

/** Where the last of this many lines on one page sits. */
function lastBaseline(lines: number): number {
  const layout = chooseLayout(lines)
  return layout.firstRow - (lines - 1) * layout.row
}

describe('how the lines share the page', () => {
  it('prints 31 at the normal size and 47 at the tightest, on one page', () => {
    expect([NORMAL_LINES, COMPACT_LINES]).toEqual([31, 47])
    expect(chooseLayout(31)).toMatchObject({ compact: false, row: 12, fontSize: 9 })
    expect(chooseLayout(47).row).toBeCloseTo(8.4, 0)
    expect(chooseLayout(47).fontSize).toBeCloseTo(7, 1)
  })

  it('never lets a line reach the total, at any count that fits one page', () => {
    for (let lines = 1; lines <= 47; lines++) {
      expect(chooseLayout(lines).linesPerPage).toBeGreaterThanOrEqual(lines)
      expect(lastBaseline(lines)).toBeGreaterThanOrEqual(TABLE_BOTTOM + 4 - 1e-6)
    }
  })

  it('tightens no more than it must', () => {
    for (let lines = 32; lines <= 47; lines++) {
      expect(chooseLayout(lines).row).toBeLessThanOrEqual(chooseLayout(lines - 1).row)
    }
    const tightened = Array.from({ length: 47 }, (_, index) => index + 1).filter((lines) => chooseLayout(lines).row < 12)
    for (const lines of tightened) expect(lastBaseline(lines)).toBeCloseTo(TABLE_BOTTOM + 4, 0)
  })

  it('continues on further pages past 47, keeping every line in order', () => {
    const lines = Array.from({ length: 100 }, (_, index) => index)
    const pages = paginate(lines, chooseLayout(lines.length).linesPerPage)
    expect(pages.map((page) => page.length)).toEqual([47, 47, 6])
    expect(pages.flat()).toEqual(lines)
  })

  it('always has a page, and at most ten', () => {
    expect(paginate([], 31)).toEqual([[]])
    expect(paginate(Array(470).fill(0), 47)).toHaveLength(10)
    expect(() => paginate(Array(471).fill(0), 47)).toThrow(TooManyLinesError)
  })
})
