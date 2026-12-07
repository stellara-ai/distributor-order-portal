import { describe, expect, it } from 'vitest'

import { coherent, daysOf, filtersOn, moreFiltersOn, literal, matchesSearch, type OrderSearch, queryOf, rangesFor, searchFrom, statusesFor, suggestionsFor, withSuggestion } from '../orderSearch.ts'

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

describe('explicit search: what typing suggests', () => {
  const names = {
    clients: [{ id: 'c1', name: 'Hospital Group' }, { id: 'c2', name: 'Café Sol' }],
    locations: [{ id: 'l1', name: 'Main kitchen', clientName: 'Hospital Group' }, { id: 'l2', name: 'Hospital café', clientName: 'Café Sol' }],
  }

  it('offers digits as an order and as an invoice, apart, then everything holding them', () => {
    expect(suggestionsFor(' 107 ', names)).toEqual([
      { kind: 'order', number: '107' },
      { kind: 'invoice', number: '107' },
      { kind: 'words', words: '107' },
    ])
  })

  it('offers a prefixed invoice number only as an invoice', () => {
    expect(suggestionsFor('hos-1070', names).map((item) => item.kind)).toEqual(['invoice', 'words'])
    expect(suggestionsFor('hos-1070', names)[0]).toEqual({ kind: 'invoice', number: 'HOS-1070' })
    expect(suggestionsFor('303072-b', names)[0]).toEqual({ kind: 'invoice', number: '303072-B' })
    expect(suggestionsFor('cafe', names).some((item) => item.kind === 'invoice')).toBe(false)
  })

  it('offers clients and locations by name, accents and case aside, names starting with it first', () => {
    expect(suggestionsFor('cafe', names)).toEqual([
      { kind: 'client', id: 'c2', name: 'Café Sol' },
      { kind: 'location', id: 'l2', name: 'Hospital café', clientName: 'Café Sol' },
      { kind: 'words', words: 'cafe' },
    ])
    expect(suggestionsFor('hosp', names).filter((item) => item.kind === 'location').map((item) => item.kind === 'location' && item.id)).toEqual(['l2'])
  })

  it('offers nothing for nothing typed', () => {
    expect(suggestionsFor('   ', names)).toEqual([])
  })

  it('picks one number, replacing the other and the words; a client drops the location; the rest stays', () => {
    const asked: OrderSearch = { words: '10', invoiceNumber: '2041', locationId: 'l1', range: 'thisWeek', statuses: ['confirmed'], sort: 'delivery', descending: true }
    expect(withSuggestion(asked, { kind: 'order', number: '1070' })).toEqual({ orderNumber: '1070', locationId: 'l1', range: 'thisWeek', statuses: ['confirmed'], sort: 'delivery', descending: true })
    expect(withSuggestion(asked, { kind: 'client', id: 'c1', name: 'Hospital Group' })).toMatchObject({ clientId: 'c1', words: '10' })
    expect(withSuggestion(asked, { kind: 'client', id: 'c1', name: 'Hospital Group' })).not.toHaveProperty('locationId')
  })

  it('keeps the numbers in the address, and leaves out ones that are not numbers', () => {
    const search = searchFrom({ no: '1070', inv: 'hos-2041' })
    expect(search).toMatchObject({ orderNumber: '1070', invoiceNumber: 'HOS-2041' })
    expect(queryOf(search)).toEqual({ no: '1070', inv: 'HOS-2041' })
    expect(searchFrom({ no: '10a', inv: '%' })).toEqual({ statuses: [], sort: 'delivery', descending: true })
  })
})

describe('more filters', () => {
  it('keep their conditions in the address, money in dollars, and leave out what is not a number', () => {
    const search = searchFrom({ ifrom: '2040', ito: '2060', min: '500', max: '1250.5', product: ' Eggs ', by: 'Ana', has: 'note,nope,noPrice' })
    expect(search).toMatchObject({ invoiceFrom: 2040, invoiceTo: 2060, totalMin: 50000, totalMax: 125050, product: 'Eggs', sentBy: 'Ana', has: ['noPrice', 'note'] })
    expect(queryOf(search)).toMatchObject({ ifrom: '2040', ito: '2060', min: '500', max: '1250.5', product: 'Eggs', by: 'Ana', has: 'noPrice,note' })
    expect(searchFrom(queryOf(search))).toEqual(search)
    expect(searchFrom({ ifrom: 'x', min: '-5', max: '1.234' })).toEqual({ statuses: [], sort: 'delivery', descending: true })
  })

  it('count as filters: a range once, each thing to have once', () => {
    const search: OrderSearch = { invoiceFrom: 1, invoiceTo: 9, totalMin: 100, has: ['note', 'request'], statuses: [], sort: 'delivery', descending: true }
    expect(moreFiltersOn(search)).toBe(4)
    expect(filtersOn(search)).toBe(4)
  })

  it('keep the payment states asked in the address, once each, each counted once', () => {
    const search = searchFrom({ pay: 'overdue,nope,unpaid,overdue' })
    expect(search.payment).toEqual(['unpaid', 'overdue'])
    expect(queryOf(search)).toEqual({ pay: 'unpaid,overdue' })
    expect(searchFrom(queryOf(search))).toEqual(search)
    expect(moreFiltersOn(search)).toBe(2)
    expect(searchFrom({ pay: 'nope' })).toEqual({ statuses: [], sort: 'delivery', descending: true })
  })

  it('put the ends of a range the right way round', () => {
    const search: OrderSearch = { invoiceFrom: 90, invoiceTo: 10, totalMin: 500, totalMax: 100, statuses: [], sort: 'delivery', descending: true }
    expect(coherent(search, '2026-12-03')).toMatchObject({ invoiceFrom: 10, invoiceTo: 90, totalMin: 100, totalMax: 500 })
  })
})
