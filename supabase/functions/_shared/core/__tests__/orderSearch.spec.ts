import { describe, expect, it } from 'vitest'

import { coherent, daysOf, filtersOn, literal, matchesSearch, type OrderSearch, queryOf, rangesFor, searchFrom, statusesFor } from '../orderSearch.ts'

const client = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'

describe('a search in the page’s address', () => {
  it('reads what it understands and leaves out the rest', () => {
    expect(searchFrom({ q: ' 1052 ', range: 'thisWeek', status: 'confirmed,delivered,nope', client, location: 'not-an-id', sort: 'client', dir: 'asc' })).toEqual({
      words: '1052',
      range: 'thisWeek',
      statuses: ['confirmed', 'delivered'],
      clientId: client,
      sort: 'client',
      descending: false,
    })
  })

  it('is the plain list with nothing asked, and writes back only what differs', () => {
    const plain = searchFrom({})
    expect(plain).toEqual({ statuses: [], sort: 'delivery', descending: true })
    expect(queryOf(plain)).toEqual({})
    const custom = searchFrom({ range: 'custom', from: '2026-11-01', to: '2026-11-30', status: 'canceled' })
    expect(queryOf(custom)).toEqual({ range: 'custom', from: '2026-11-01', to: '2026-11-30', status: 'canceled' })
    expect(searchFrom(queryOf(custom))).toEqual(custom)
  })

  it('keeps own days only for a custom range', () => {
    expect(searchFrom({ range: 'today', from: '2026-11-01' })).not.toHaveProperty('from')
  })
})

describe('named delivery ranges', () => {
  const today = '2026-12-03' // a Thursday
  it.each([
    ['today', { from: '2026-12-03', to: '2026-12-03' }],
    ['tomorrow', { from: '2026-12-04', to: '2026-12-04' }],
    ['thisWeek', { from: '2026-11-30', to: '2026-12-06' }],
    ['lastWeek', { from: '2026-11-23', to: '2026-11-29' }],
    ['thisMonth', { from: '2026-12-01', to: '2026-12-31' }],
    ['lastMonth', { from: '2026-11-01', to: '2026-11-30' }],
  ] as const)('%s', (range, days) => {
    expect(daysOf({ range }, today)).toEqual(days)
  })

  it('a week starting on a Monday, and a month across a year', () => {
    expect(daysOf({ range: 'thisWeek' }, '2026-11-30')).toEqual({ from: '2026-11-30', to: '2026-12-06' })
    expect(daysOf({ range: 'lastMonth' }, '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(daysOf({}, today)).toEqual({})
  })
})

describe('the rest', () => {
  it('counts the filters on, not the words or the sort', () => {
    expect(filtersOn(searchFrom({ q: 'x', sort: 'client', range: 'today', status: 'sent', client }))).toBe(3)
  })
  it('matches typed words literally', () => {
    expect(literal('50%_off\\')).toBe('50\\%\\_off\\\\')
  })
})

describe('a customer’s own search', () => {
  const order = { reference: '1052', deliveryDate: '2026-12-03', status: 'confirmed', lines: [{ name: { en: 'Roma tomatoes', es: 'Tomates roma' } }], requests: [{ text: 'Café molido' }] }
  const asked = (query: Record<string, string>) => searchFrom(query)
  it('finds by number, product in either language without accents, or a request', () => {
    expect(matchesSearch(order, asked({ q: '105' }), '2026-12-03')).toBe(true)
    expect(matchesSearch(order, asked({ q: 'tomates' }), '2026-12-03')).toBe(true)
    expect(matchesSearch(order, asked({ q: 'cafe' }), '2026-12-03')).toBe(true)
    expect(matchesSearch(order, asked({ q: 'milk' }), '2026-12-03')).toBe(false)
  })
  it('keeps to the days and statuses asked', () => {
    expect(matchesSearch(order, asked({ range: 'today', status: 'confirmed' }), '2026-12-03')).toBe(true)
    expect(matchesSearch(order, asked({ range: 'lastWeek' }), '2026-12-03')).toBe(false)
    expect(matchesSearch(order, asked({ status: 'delivered' }), '2026-12-03')).toBe(false)
  })
})

describe('searching by which day', () => {
  it('keeps the kind of day in the address only with a range', () => {
    expect(searchFrom({ range: 'thisWeek', on: 'invoiced' })).toMatchObject({ range: 'thisWeek', dateOf: 'invoiced' })
    expect(searchFrom({ on: 'invoiced' })).not.toHaveProperty('dateOf')
    expect(queryOf(searchFrom({ range: 'today', on: 'ordered' }))).toEqual({ range: 'today', on: 'ordered' })
  })
  it('matches a customer’s order by the day it was placed or invoiced, and leaves out one not invoiced yet', () => {
    const order = { reference: '1052', deliveryDate: '2026-12-05', sentAt: '2026-12-03T14:00:00Z', status: 'sent', lines: [] }
    expect(matchesSearch(order, searchFrom({ range: 'today', on: 'ordered' }), '2026-12-03')).toBe(true)
    expect(matchesSearch(order, searchFrom({ range: 'today' }), '2026-12-03')).toBe(false)
    expect(matchesSearch(order, searchFrom({ range: 'today', on: 'invoiced' }), '2026-12-03')).toBe(false)
  })
})

describe('a search whose choices fit together', () => {
  const today = '2026-12-03'
  const base: OrderSearch = { statuses: [], sort: 'delivery', descending: true }

  it('asks for tomorrow only by delivery day', () => {
    expect(rangesFor(undefined)).toContain('tomorrow')
    expect(rangesFor('ordered')).not.toContain('tomorrow')
    expect(rangesFor('invoiced')).not.toContain('tomorrow')
  })

  it('by invoice day, finds only invoiced or delivered orders', () => {
    expect(statusesFor({ dateOf: 'invoiced', range: 'thisWeek' }, today)).toEqual(['confirmed', 'delivered'])
  })

  it('by delivery day wholly to come, finds no order delivered yet', () => {
    expect(statusesFor({ range: 'tomorrow' }, today)).not.toContain('delivered')
    expect(statusesFor({ range: 'custom', from: '2026-12-10' }, today)).not.toContain('delivered')
    expect(statusesFor({ range: 'thisWeek' }, today)).toContain('delivered')
  })

  it('takes off what no longer fits, and keeps the rest', () => {
    expect(coherent({ ...base, dateOf: 'invoiced', range: 'thisMonth', statuses: ['sent', 'confirmed', 'canceled'] }, today)).toMatchObject({ range: 'thisMonth', statuses: ['confirmed'] })
    expect(coherent({ ...base, dateOf: 'ordered', range: 'tomorrow', statuses: ['delivered'] }, today)).toEqual({ ...base, dateOf: 'ordered', statuses: ['delivered'] })
    expect(coherent({ ...base, range: 'tomorrow', statuses: ['sent', 'delivered'] }, today).statuses).toEqual(['sent'])
  })
})
