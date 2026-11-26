import { describe, expect, it } from 'vitest'

import { confirmOrder, OrderStatusError, undoConfirm, UndoExpiredError, undoUntil } from '../orderStatus.ts'

describe('confirming an order', () => {
  it('moves a sent order to confirmed', () => {
    expect(confirmOrder('sent')).toEqual({ status: 'confirmed', changed: true })
  })

  it('is safe to repeat: confirming a confirmed order changes nothing and is not an error', () => {
    expect(confirmOrder('confirmed')).toEqual({ status: 'confirmed', changed: false })
  })

  it('refuses to confirm an order that was already delivered', () => {
    expect(() => confirmOrder('delivered')).toThrow(OrderStatusError)
  })
})

describe('undoing a confirmation', () => {
  const confirmedAt = '2026-11-24T15:00:00.000Z'

  it('takes a confirmed order back to sent, for two minutes', () => {
    const order = { status: 'confirmed' as const, confirmedAt }
    expect(undoConfirm(order, '2026-11-24T15:00:30.000Z')).toEqual({ status: 'sent', changed: true })
    expect(undoConfirm(order, '2026-11-24T15:02:00.000Z')).toEqual({ status: 'sent', changed: true })
    expect(() => undoConfirm(order, '2026-11-24T15:02:00.001Z')).toThrow(UndoExpiredError)
  })

  it('refuses one whose time is not known', () => {
    expect(() => undoConfirm({ status: 'confirmed' }, confirmedAt)).toThrow(UndoExpiredError)
  })

  it('leaves a sent order as it is, so undoing twice is harmless', () => {
    expect(undoConfirm({ status: 'sent' }, confirmedAt)).toEqual({ status: 'sent', changed: false })
  })

  it('refuses a delivered order, and a canceled one', () => {
    expect(() => undoConfirm({ status: 'delivered', confirmedAt }, confirmedAt)).toThrow(OrderStatusError)
    expect(() => undoConfirm({ status: 'canceled' }, confirmedAt)).toThrow(OrderStatusError)
  })

  it('says until when, for a confirmed order only', () => {
    expect(undoUntil({ status: 'confirmed', confirmedAt })).toBe('2026-11-24T15:02:00.000Z')
    expect(undoUntil({ status: 'confirmed' })).toBeUndefined()
    expect(undoUntil({ status: 'sent', confirmedAt })).toBeUndefined()
  })

  it('takes the end the database kept, so a business with no wait has nothing to undo', () => {
    expect(undoUntil({ status: 'confirmed', confirmedAt, undoUntil: confirmedAt })).toBe(confirmedAt)
    expect(() => undoConfirm({ status: 'confirmed', confirmedAt, undoUntil: confirmedAt }, '2026-11-24T15:00:00.001Z')).toThrow(UndoExpiredError)
  })
})
