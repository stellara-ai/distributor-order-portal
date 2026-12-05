import { describe, expect, it } from 'vitest'

import { fitTools, slotsTaken } from '../toolbarFit'

const tool = (key: string, priority: number, final = false) => ({ key, priority, final })
const keys = (tools: { key: string }[]) => tools.map((item) => item.key)

describe('the tools in a bottom toolbar', () => {
  it('shows every tool, by priority, when they fit', () => {
    const fit = fitTools([tool('day', 3), tool('print', 1)], 3)
    expect(keys(fit.shown)).toEqual(['print', 'day'])
    expect(fit.more).toEqual([])
  })

  it('fills every slot when the tools match them exactly, with no More', () => {
    const fit = fitTools([tool('search', 1), tool('filters', 2), tool('export', 3)], 3)
    expect(keys(fit.shown)).toEqual(['search', 'filters', 'export'])
    expect(fit.more).toEqual([])
  })

  it('keeps the last slot for More when they do not fit, the rest in it by priority', () => {
    const fit = fitTools([tool('d', 4), tool('a', 1), tool('c', 3), tool('b', 2)], 3)
    expect(keys(fit.shown)).toEqual(['a', 'b'])
    expect(keys(fit.more)).toEqual(['c', 'd'])
  })

  it('puts what cannot be undone in More, last, even with room to spare', () => {
    const fit = fitTools([tool('void', 9, true), tool('print', 1), tool('unsigned', 4), tool('day', 5)], 3)
    expect(keys(fit.shown)).toEqual(['print', 'unsigned'])
    expect(keys(fit.more)).toEqual(['day', 'void'])
  })

  it('never makes More for one tool: that tool stands in the bar as itself', () => {
    const fit = fitTools([tool('void', 9, true), tool('print', 1), tool('unsigned', 4)], 3)
    expect(keys(fit.shown)).toEqual(['print', 'unsigned', 'void'])
    expect(fit.more).toEqual([])
    expect(keys(fitTools([tool('a', 1), tool('b', 2), tool('c', 3), tool('d', 4)], 3).more)).toEqual(['c', 'd'])
  })

  it('lists the overflow before what cannot be undone', () => {
    const fit = fitTools([tool('cancel', 9, true), tool('c', 3), tool('a', 1), tool('b', 2)], 3)
    expect(keys(fit.shown)).toEqual(['a', 'b'])
    expect(keys(fit.more)).toEqual(['c', 'cancel'])
  })

  it('shows what cannot be undone as itself when it is the only tool', () => {
    const fit = fitTools([tool('cancel', 9, true)], 3)
    expect(keys(fit.shown)).toEqual(['cancel'])
    expect(fit.more).toEqual([])
  })

  it('shows nothing when there are no tools', () => {
    expect(fitTools([], 3)).toEqual({ shown: [], more: [] })
  })
})

describe('the slots a bar\'s tools take', () => {
  it('counts the tools shown, and More once when it holds any', () => {
    expect(slotsTaken([], 3)).toBe(0)
    expect(slotsTaken([tool('a', 1), tool('b', 2)], 3)).toBe(2)
    expect(slotsTaken([tool('a', 1), tool('b', 2), tool('c', 3), tool('d', 4)], 3)).toBe(3)
    expect(slotsTaken([tool('a', 1), tool('void', 9, true)], 3)).toBe(2)
  })
})
