import { describe, expect, it } from 'vitest'

import { confirmOrder, OrderStatusError, undoConfirm } from '../orderStatus.ts'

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
  it('takes a confirmed order back to sent', () => {
    expect(undoConfirm('confirmed')).toEqual({ status: 'sent', changed: true })
  })

  it('leaves a sent order as it is, so undoing twice is harmless', () => {
    expect(undoConfirm('sent')).toEqual({ status: 'sent', changed: false })
  })

  it('refuses a delivered order', () => {
    expect(() => undoConfirm('delivered')).toThrow(OrderStatusError)
  })
})
