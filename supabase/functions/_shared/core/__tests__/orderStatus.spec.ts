import { describe, expect, it } from 'vitest'

import { confirmOrder, OrderStatusError } from '../orderStatus.ts'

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
