import { describe, expect, it } from 'vitest'

import { USUAL_WINDOW_DAYS, usualFromHistory } from '../usual.ts'

const order = (orderedOn: string, lines: [string, number][]) => ({
  orderedOn,
  lines: lines.map(([productId, quantity]) => ({ productId, quantity })),
})

function usual(...args: Parameters<typeof usualFromHistory>) {
  return Object.fromEntries(usualFromHistory(...args).map((line) => [line.productId, line.usualQuantity]))
}

describe('the usual list, from a location’s order history', () => {
  it('looks back four weeks, measured on two months of real orders', () => {
    expect(USUAL_WINDOW_DAYS).toBe(28)
  })

  it('holds every product ordered within the window; one never ordered twice at the same quantity shows its most recent', () => {
    const history = [
      order('2026-11-17', [['milk', 30000], ['eggs', 2000]]),
      order('2026-11-03', [['milk', 24000], ['butter', 1000]]),
    ]
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 30000, eggs: 2000, butter: 1000 })
  })

  it('shows the quantity ordered most often, not the most recent', () => {
    const history = [
      order('2026-11-17', [['milk', 30000]]),
      order('2026-11-12', [['milk', 24000]]),
      order('2026-11-05', [['milk', 24000]]),
    ]
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 24000 })
  })

  it('takes the more recent of two quantities ordered equally often', () => {
    const history = [
      order('2026-11-17', [['milk', 24000]]),
      order('2026-11-14', [['milk', 30000]]),
      order('2026-11-10', [['milk', 30000]]),
      order('2026-11-03', [['milk', 24000]]),
    ]
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 24000 })
  })

  it('counts days, so two orders on one day are one quantity', () => {
    const history = [
      order('2026-11-17', [['milk', 5000]]),
      order('2026-11-17', [['milk', 5000]]),
      order('2026-11-10', [['milk', 12000]]),
      order('2026-11-03', [['milk', 12000]]),
    ]
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 12000 })
  })

  it('does not count quantities ordered before the window', () => {
    const history = [
      order('2026-11-17', [['milk', 30000]]),
      order('2026-10-20', [['milk', 24000]]),
      order('2026-10-15', [['milk', 24000]]),
    ]
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 30000 })
  })

  it('leaves out products last ordered before the window', () => {
    const history = [order('2026-11-17', [['milk', 30000]]), order('2026-10-22', [['bananas', 3000]])]
    // 2026-10-22 is 29 days before 2026-11-20.
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 30000 })
  })

  it('includes an order exactly at the edge of the window', () => {
    // 2026-10-23 is 28 days before 2026-11-20.
    expect(usual([order('2026-10-23', [['bananas', 3000]])], '2026-11-20', 28)).toEqual({ bananas: 3000 })
  })

  it('adds up a product ordered twice on one day', () => {
    const history = [
      order('2026-11-17', [['milk', 30000]]),
      order('2026-11-17', [['milk', 5000]]),
      order('2026-11-10', [['milk', 12000]]),
    ]
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 35000 })
  })

  it('does not depend on the order the history arrives in', () => {
    const history = [order('2026-11-03', [['milk', 24000]]), order('2026-11-17', [['milk', 30000]])]
    expect(usual(history, '2026-11-20', 28)).toEqual({ milk: 30000 })
  })

  it('ignores orders dated today or later, and lines with no quantity', () => {
    const history = [order('2026-11-20', [['milk', 30000]]), order('2026-11-18', [['eggs', 0], ['flour', 1000]])]
    expect(usual(history, '2026-11-20', 28)).toEqual({ flour: 1000 })
  })

  it('is empty for a location with no orders', () => {
    expect(usualFromHistory([], '2026-11-20', 28)).toEqual([])
  })
})
