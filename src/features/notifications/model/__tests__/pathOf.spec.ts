import { describe, expect, it } from 'vitest'

import { pathOf } from '..'

describe('where a notification leads in the app', () => {
  it('keeps the path and query of the link written for email, whatever its address', () => {
    expect(pathOf('https://order.example.com/order/history?order=1035')).toBe('/order/history?order=1035')
    expect(pathOf('https://other.example.com/office/orders/1035')).toBe('/office/orders/1035')
  })

  it('leads nowhere without a link, or with one that is not one', () => {
    expect(pathOf(undefined)).toBeUndefined()
    expect(pathOf('not a link')).toBeUndefined()
  })
})
