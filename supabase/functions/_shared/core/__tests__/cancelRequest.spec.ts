import { describe, expect, it } from 'vitest'

import { askToCancel, canAskToCancel, cancelAsked, cancelByBusiness, cancelOrder, keepOrder, withdrawCancel } from '../cancelRequest.ts'
import { canChefChange } from '../chefChanges.ts'
import { canChangeOrder } from '../orderChanges.ts'
import { confirmOrder, OrderStatusError, undoConfirm } from '../orderStatus.ts'

const sent = { status: 'sent' as const, revision: 3 }
const who = { at: '2026-11-24T14:00:00Z', by: 'Ana Ruiz' }
const asked = askToCancel(sent, who)

describe('asking to cancel', () => {
  it('marks the order, which stays sent, and raises its revision', () => {
    expect(asked).toEqual({ status: 'sent', revision: 4, cancelRequest: who })
    expect(cancelAsked(asked)).toBe(true)
  })

  it('may be repeated without changing anything', () => {
    expect(askToCancel(asked, { ...who, at: 'later' })).toBe(asked)
  })

  it('is refused once the order is invoiced, delivered or canceled', () => {
    for (const status of ['confirmed', 'delivered', 'canceled'] as const) {
      expect(canAskToCancel({ status })).toBe(false)
      expect(() => askToCancel({ ...sent, status }, who)).toThrow(OrderStatusError)
    }
  })

  it('can be taken back, which also may be repeated', () => {
    const back = withdrawCancel(asked)
    expect(back).toEqual({ status: 'sent', revision: 5 })
    expect(withdrawCancel(back)).toBe(back)
  })
})

describe("the office's answer", () => {
  it('cancels the order for good', () => {
    const canceled = cancelOrder(asked)
    expect(canceled).toMatchObject({ status: 'canceled', revision: 5, cancelRequest: who })
    expect(cancelOrder(canceled)).toBe(canceled)
    expect(() => confirmOrder('canceled')).toThrow(OrderStatusError)
    expect(() => undoConfirm({ status: 'canceled' }, '2026-11-24T15:00:00Z')).toThrow(OrderStatusError)
    expect(canChefChange('canceled')).toBe(false)
    expect(canChangeOrder({ status: 'canceled' })).toBe(false)
  })

  it('or keeps it; the chef may not ask or take back again', () => {
    const kept = keepOrder(asked, '2026-11-24T15:00:00Z')
    expect(kept).toMatchObject({ status: 'sent', revision: 5, cancelRequest: { keptAt: '2026-11-24T15:00:00Z' } })
    expect(keepOrder(kept, 'later')).toBe(kept)
    expect(cancelAsked(kept)).toBe(false)
    expect(() => askToCancel(kept, who)).toThrow(OrderStatusError)
    expect(() => withdrawCancel(kept)).toThrow(OrderStatusError)
    expect(() => cancelOrder(kept)).toThrow(OrderStatusError)
  })

  it('answers only an order the kitchen asked to cancel', () => {
    expect(() => cancelOrder(sent)).toThrow(OrderStatusError)
    expect(() => keepOrder(sent, 'now')).toThrow(OrderStatusError)
    expect(() => cancelOrder({ ...asked, status: 'confirmed' as const })).toThrow(OrderStatusError)
  })
})

describe('the business canceling an order itself', () => {
  const sent = { status: 'sent' as const, revision: 3 }
  it('cancels a sent order, keeping why', () => {
    expect(cancelByBusiness(sent, 'Out of stock')).toEqual({ status: 'canceled', revision: 4, cancelReason: 'Out of stock' })
    expect(cancelByBusiness(sent)).toEqual({ status: 'canceled', revision: 4 })
  })
  it('changes nothing done again', () => {
    expect(cancelByBusiness({ status: 'canceled' as const, revision: 4 }, 'x')).toEqual({ status: 'canceled', revision: 4 })
  })
  it('cancels an invoiced or delivered order too: the database voids its invoice with the reason', () => {
    expect(cancelByBusiness({ status: 'confirmed' as const, revision: 4 }, 'Duplicate')).toEqual({ status: 'canceled', revision: 5, cancelReason: 'Duplicate' })
    expect(cancelByBusiness({ status: 'delivered' as const, revision: 6 }, 'Refused')).toEqual({ status: 'canceled', revision: 7, cancelReason: 'Refused' })
  })
})
