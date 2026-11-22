import { describe, expect, it } from 'vitest'

import { quantitiesFromLastTime, sameQuantities } from '../usual'

describe('filling the order the same as last time', () => {
  const listed = new Set(['milk', 'eggs', 'rolls'])

  it('gives each usual product its last quantity', () => {
    const last = new Map([['milk', 24000], ['eggs', 2000]])
    expect(quantitiesFromLastTime(last, (id) => listed.has(id))).toEqual({ milk: 24000, eggs: 2000 })
  })

  it('leaves out a product the business no longer lists', () => {
    const last = new Map([['milk', 24000], ['saffron', 1000]])
    expect(quantitiesFromLastTime(last, (id) => listed.has(id))).toEqual({ milk: 24000 })
  })

  it('leaves out a product last ordered at zero', () => {
    const last = new Map([['milk', 0], ['eggs', 2000]])
    expect(quantitiesFromLastTime(last, (id) => listed.has(id))).toEqual({ eggs: 2000 })
  })
})

describe('whether an order is still exactly what was filled in', () => {
  it('is while nothing changed, whatever the order of the products', () => {
    expect(sameQuantities({ milk: 24000, eggs: 2000 }, { eggs: 2000, milk: 24000 })).toBe(true)
  })

  it('is not once a quantity changed, or a product was added or removed', () => {
    expect(sameQuantities({ milk: 24000, eggs: 2000 }, { milk: 20000, eggs: 2000 })).toBe(false)
    expect(sameQuantities({ milk: 24000 }, { milk: 24000, eggs: 2000 })).toBe(false)
    expect(sameQuantities({ milk: 24000, eggs: 2000 }, { milk: 24000 })).toBe(false)
  })
})
