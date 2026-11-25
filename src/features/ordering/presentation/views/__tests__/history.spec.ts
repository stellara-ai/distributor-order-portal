import { describe, expect, it } from 'vitest'

import type { PastOrder } from '../../../model'
import { ordersDueOn, splitHistory } from '../history'

function order(reference: string, deliveryDate: string, status: PastOrder['status'] = 'delivered', sentAt = `${deliveryDate}T08:00:00Z`): PastOrder {
  return { reference, locationId: 'kitchen', placedBy: { name: 'Ana Ruiz', email: 'ana@example.com' }, sentAt, deliveryDate, status, revision: 1, note: '', requests: [], lines: [] }
}

const today = '2026-11-20'

describe('a location’s orders, upcoming and past', () => {
  it('puts orders not yet delivered under upcoming, soonest first', () => {
    const { upcoming } = splitHistory(
      [order('sun', '2026-11-22', 'sent'), order('tomorrow', '2026-11-21', 'confirmed'), order('today', '2026-11-20', 'sent')],
      today,
    )
    expect(upcoming.map((item) => item.reference)).toEqual(['today', 'tomorrow', 'sun'])
  })

  it('groups upcoming orders by their delivery day, soonest first', () => {
    const { upcomingDays } = splitHistory(
      [order('sun', '2026-11-22', 'sent'), order('second', '2026-11-21', 'sent', '2026-11-19T15:00:00Z'), order('first', '2026-11-21', 'confirmed', '2026-11-19T08:00:00Z')],
      today,
    )
    expect(upcomingDays.map((group) => [group.day, group.orders.map((item) => item.reference)])).toEqual([
      ['2026-11-21', ['first', 'second']],
      ['2026-11-22', ['sun']],
    ])
  })

  it('puts delivered orders and earlier days under past, newest first, grouped by month', () => {
    const { pastMonths } = splitHistory(
      [order('nov-12', '2026-11-12'), order('oct-30', '2026-10-30'), order('nov-18', '2026-11-18', 'confirmed'), order('oct-02', '2026-10-02')],
      today,
    )
    expect(pastMonths).toEqual([
      { month: '2026-11', orders: [expect.objectContaining({ reference: 'nov-18' }), expect.objectContaining({ reference: 'nov-12' })] },
      { month: '2026-10', orders: [expect.objectContaining({ reference: 'oct-30' }), expect.objectContaining({ reference: 'oct-02' })] },
    ])
  })

  it('treats a delivered order as past even when its day is today', () => {
    const { upcoming, pastMonths } = splitHistory([order('done', '2026-11-20', 'delivered')], today)
    expect(upcoming).toEqual([])
    expect(pastMonths[0]?.orders[0]?.reference).toBe('done')
  })

  it('shows the last two months of past orders and counts the older ones', () => {
    const orders = [order('recent', '2026-10-01'), order('edge', '2026-09-20'), order('old', '2026-09-19'), order('older', '2026-06-01')]
    const shown = splitHistory(orders, today)
    expect(shown.pastMonths.flatMap((group) => group.orders.map((item) => item.reference))).toEqual(['recent', 'edge'])
    expect(shown.olderCount).toBe(2)
    const all = splitHistory(orders, today, { showOlder: true })
    expect(all.pastMonths.flatMap((group) => group.orders.map((item) => item.reference))).toEqual(['recent', 'edge', 'old', 'older'])
    expect(all.olderCount).toBe(0)
  })
})

describe('orders the office already has for a day', () => {
  const history = [
    order('early', '2026-11-23', 'sent', '2026-11-21T08:00:00Z'),
    order('other-day', '2026-11-24', 'sent'),
    order('later', '2026-11-23', 'confirmed', '2026-11-21T15:00:00Z'),
    order('arrived', '2026-11-23', 'delivered'),
  ]

  it('are those still to be delivered that day, newest first', () => {
    expect(ordersDueOn(history, '2026-11-23').map((item) => item.reference)).toEqual(['later', 'early'])
  })

  it('are none for a day with no order, or before a day is chosen', () => {
    expect(ordersDueOn(history, '2026-11-25')).toEqual([])
    expect(ordersDueOn(history, undefined)).toEqual([])
  })
})

describe('a canceled order', () => {
  it('is past, and not an order due on its day', () => {
    const canceled = order('gone', '2026-11-30', 'canceled')
    const split = splitHistory([canceled, order('next', '2026-11-30', 'sent')], '2026-11-23')
    expect(split.upcoming.map((item) => item.reference)).toEqual(['next'])
    expect(split.pastMonths[0]?.orders.map((item) => item.reference)).toEqual(['gone'])
    expect(ordersDueOn([canceled], '2026-11-30')).toEqual([])
  })
})
