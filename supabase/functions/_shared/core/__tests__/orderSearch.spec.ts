import { describe, expect, it } from 'vitest'

import { daysOf, filtersOn, literal, queryOf, searchFrom } from '../orderSearch.ts'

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
