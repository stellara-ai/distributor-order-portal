import { describe, expect, it } from 'vitest'

import { USUAL_RULE, usualFromHistory } from '../usual.ts'

const order = (orderedOn: string, lines: [string, number][]) => ({
  orderedOn,
  lines: lines.map(([productId, quantity]) => ({ productId, quantity })),
})

function usual(...args: Parameters<typeof usualFromHistory>) {
  return Object.fromEntries(usualFromHistory(...args).map((line) => [line.productId, line.usualQuantity]))
}

/** Ten order days, newest first, from 2026-11-19 back, each holding milk plus whatever `extra` adds on that day (0 is the newest). */
function tenDays(extra: (day: number) => [string, number][] = () => []) {
  return Array.from({ length: 10 }, (_, day) => order(`2026-11-${String(19 - day).padStart(2, '0')}`, [['milk', 1000], ...extra(day)]))
}

describe('the usual list, from a location’s order history', () => {
  it('keeps what the replay of real orders chose: 40% of the last 10 order days, at least twice, and in one of the last 4', () => {
    expect(USUAL_RULE).toEqual({ lookBack: 10, sharePercent: 40, atLeast: 2, recent: 4 })
  })

  it('holds a product ordered on 4 of the last 10 order days, and leaves out one ordered on 3', () => {
    const history = tenDays((day) => [...(day < 4 ? [['eggs', 2000] as [string, number]] : []), ...(day < 3 ? [['butter', 1000] as [string, number]] : [])])
    expect(usual(history, '2026-11-20')).toEqual({ milk: 1000, eggs: 2000 })
  })

  it('leaves out a product not ordered in any of the last 4 order days, however often before', () => {
    const history = tenDays((day) => (day >= 4 ? [['flour', 5000]] : []))
    expect(usual(history, '2026-11-20')).toEqual({ milk: 1000 })
  })

  it('looks only at the last 10 order days', () => {
    const older = Array.from({ length: 6 }, (_, day) => order(`2026-10-${String(20 + day).padStart(2, '0')}`, [['salt', 1000]]))
    const history = [...tenDays((day) => (day === 0 ? [['salt', 1000]] : [])), ...older]
    expect(usual(history, '2026-11-20')).toEqual({ milk: 1000 })
  })

  it('gives a new location a list from its second order day: the share is of the days it has', () => {
    expect(usual([order('2026-11-17', [['milk', 1000]])], '2026-11-20')).toEqual({})
    const two = [order('2026-11-17', [['milk', 1000], ['eggs', 2000]]), order('2026-11-14', [['milk', 1000]])]
    expect(usual(two, '2026-11-20')).toEqual({ milk: 1000 })
    const three = [...two, order('2026-11-10', [['eggs', 2000]])]
    expect(usual(three, '2026-11-20')).toEqual({ milk: 1000, eggs: 2000 })
  })

  it('shows the quantity ordered most often, not the most recent', () => {
    const history = [order('2026-11-17', [['milk', 30000]]), order('2026-11-12', [['milk', 24000]]), order('2026-11-05', [['milk', 24000]])]
    expect(usual(history, '2026-11-20')).toEqual({ milk: 24000 })
  })

  it('takes the more recent of two quantities ordered equally often', () => {
    const history = [
      order('2026-11-17', [['milk', 24000]]),
      order('2026-11-14', [['milk', 30000]]),
      order('2026-11-10', [['milk', 30000]]),
      order('2026-11-03', [['milk', 24000]]),
    ]
    expect(usual(history, '2026-11-20')).toEqual({ milk: 24000 })
  })

  it('counts days: two orders on one day are one order day, their quantities added up', () => {
    const history = [order('2026-11-17', [['milk', 30000]]), order('2026-11-17', [['milk', 5000]]), order('2026-11-10', [['milk', 35000]])]
    expect(usual(history, '2026-11-20')).toEqual({ milk: 35000 })
  })

  it('does not depend on the order the history arrives in', () => {
    const history = [order('2026-11-03', [['milk', 24000]]), order('2026-11-17', [['milk', 30000]]), order('2026-11-10', [['milk', 30000]])]
    expect(usual(history, '2026-11-20')).toEqual({ milk: 30000 })
  })

  it('ignores orders dated today or later, and lines with no quantity', () => {
    const history = [
      order('2026-11-20', [['milk', 30000]]),
      order('2026-11-18', [['eggs', 0], ['flour', 1000]]),
      order('2026-11-15', [['eggs', 0], ['flour', 1000]]),
    ]
    expect(usual(history, '2026-11-20')).toEqual({ flour: 1000 })
  })

  it('takes another rule, for a business that sets its own', () => {
    const history = tenDays((day) => (day < 2 ? [['eggs', 2000]] : []))
    expect(usual(history, '2026-11-20', { lookBack: 10, sharePercent: 20, atLeast: 2, recent: 4 })).toEqual({ milk: 1000, eggs: 2000 })
  })

  it('is empty for a location with no orders', () => {
    expect(usualFromHistory([], '2026-11-20')).toEqual([])
  })
})
