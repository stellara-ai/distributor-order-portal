import { describe, expect, it } from 'vitest'

import { applyChefChange, type ChangeableOrder, orderDifferences, StaleOrderError } from '../chefChanges.ts'
import type { Weekday } from '../ordering.ts'
import { askedDay, DeliveryMoveError, mayMoveTo, moveDelivery } from '../deliveryMove.ts'
import { OrderStatusError } from '../orderStatus.ts'

const everyDay: Weekday[] = [0, 1, 2, 3, 4, 5, 6]
const today = '2026-11-24' // a Tuesday
const at = '2026-11-24T14:00:00Z'
const options = { today, deliveryWeekdays: everyDay, at }

const line = { productId: 'milk', unitPrice: 419, quantity: 2000 }
type Line = typeof line
type Request = { id: string; text: string; quantity: number }
type Order = ChangeableOrder<Line, Request>
const order: Order = {
  status: 'sent',
  revision: 3,
  deliveryDate: '2026-11-23',
  note: '',
  lines: [line],
  requests: [],
}

describe('the days the office may move an order to', () => {
  it('are today and later, on a day the business delivers, up to sixty days ahead', () => {
    expect(mayMoveTo('2026-11-23', today, everyDay)).toBe(false)
    expect(mayMoveTo(today, today, everyDay)).toBe(true)
    expect(mayMoveTo('2026-11-25', today, [1, 3, 5])).toBe(true)
    expect(mayMoveTo(today, today, [1, 3, 5])).toBe(false)
    expect(mayMoveTo('2027-01-23', today, everyDay)).toBe(true)
    expect(mayMoveTo('2027-01-24', today, everyDay)).toBe(false)
  })
})

describe('moving an order to another day', () => {
  it('keeps the day the chef asked for, and raises the revision', () => {
    const moved = moveDelivery(order, '2026-11-25', options)
    expect(moved).toMatchObject({ deliveryDate: '2026-11-25', revision: 4, moved: { from: '2026-11-23', at } })
    expect(askedDay(moved)).toBe('2026-11-23')
  })

  it('keeps the chef’s day through a second move', () => {
    const again = moveDelivery(moveDelivery(order, '2026-11-25', options), '2026-11-27', options)
    expect(again).toMatchObject({ deliveryDate: '2026-11-27', revision: 5, moved: { from: '2026-11-23' } })
  })

  it('changes nothing when the order is already on that day', () => {
    const moved = moveDelivery(order, '2026-11-25', options)
    expect(moveDelivery(moved, '2026-11-25', options)).toBe(moved)
  })

  it('has nothing to keep once it is back on the chef’s day', () => {
    const upcoming = { ...order, deliveryDate: '2026-11-26' }
    const back = moveDelivery(moveDelivery(upcoming, '2026-11-25', options), '2026-11-26', options)
    expect(back.deliveryDate).toBe('2026-11-26')
    expect(back).not.toHaveProperty('moved')
  })

  it('refuses a day that is past, too far, or not one the business delivers', () => {
    expect(() => moveDelivery(order, '2026-11-22', options)).toThrow(DeliveryMoveError)
    expect(() => moveDelivery(order, '2027-03-01', options)).toThrow(DeliveryMoveError)
    expect(() => moveDelivery(order, '2026-11-26', { ...options, deliveryWeekdays: [1, 3, 5] })).toThrow(DeliveryMoveError)
  })

  it('refuses an order already invoiced, delivered or canceled, and one the kitchen asked to cancel', () => {
    for (const status of ['confirmed', 'delivered', 'canceled'] as const) {
      expect(() => moveDelivery({ ...order, status }, '2026-11-25', options)).toThrow(OrderStatusError)
    }
    const asked = { ...order, cancelRequest: { at, by: 'Ana Ruiz' } }
    expect(() => moveDelivery(asked, '2026-11-25', options)).toThrow(OrderStatusError)
    expect(moveDelivery({ ...order, cancelRequest: { at, by: 'Ana Ruiz', keptAt: at } }, '2026-11-25', options).deliveryDate).toBe('2026-11-25')
  })
})

describe('a chef changing an order the office moved', () => {
  const moved = moveDelivery(order, '2026-11-25', options)
  const change = (wanted: { deliveryDate: string; quantity: number; revision?: number }) =>
    applyChefChange<Line, Request, Order>(
      moved,
      { revision: wanted.revision ?? moved.revision, deliveryDate: wanted.deliveryDate, note: '', lines: [{ productId: 'milk', quantity: wanted.quantity }], requests: [] },
      { newLine: (_, quantity) => ({ ...line, quantity }), newRequest: (request) => request, at, by: 'Ana Ruiz' },
    )

  it('is refused until they have seen the new day', () => {
    expect(() => change({ deliveryDate: '2026-11-23', quantity: 2000, revision: 3 })).toThrow(StaleOrderError)
  })

  it('leaves the office’s day as the office’s: it is not shown as the chef’s change', () => {
    const changed = change({ deliveryDate: '2026-11-25', quantity: 5000 })
    expect(changed).toMatchObject({ deliveryDate: '2026-11-25', moved: { from: '2026-11-23' }, revision: 5 })
    expect(changed.chefChange?.before.deliveryDate).toBe('2026-11-23')
    expect(changed.chefChange && orderDifferences(changed.chefChange.before, changed)).toMatchObject({ lines: [{ from: 2000, to: 5000 }] })
    expect(changed.chefChange && orderDifferences(changed.chefChange.before, changed).day).toBeUndefined()
  })

  it('replaces the office’s day with their own when they choose one', () => {
    const changed = change({ deliveryDate: '2026-11-27', quantity: 2000 })
    expect(changed.deliveryDate).toBe('2026-11-27')
    expect(changed).not.toHaveProperty('moved')
    expect(changed.chefChange && orderDifferences(changed.chefChange.before, changed).day).toEqual({ from: '2026-11-23', to: '2026-11-27' })
  })

  it('may take it back to the day they first asked for', () => {
    const upcoming = moveDelivery({ ...order, deliveryDate: '2026-11-26' }, '2026-11-25', options)
    const back = applyChefChange<Line, Request, Order>(
      upcoming,
      { revision: upcoming.revision, deliveryDate: '2026-11-26', note: '', lines: [{ productId: 'milk', quantity: 2000 }], requests: [] },
      { newLine: () => undefined, newRequest: (request) => request, at, by: 'Ana Ruiz' },
    )
    expect(back).toMatchObject({ deliveryDate: '2026-11-26', revision: upcoming.revision + 1 })
    expect(back).not.toHaveProperty('moved')
    expect(back).not.toHaveProperty('chefChange')
  })
})
