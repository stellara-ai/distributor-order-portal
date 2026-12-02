import { describe, expect, it } from 'vitest'

import { appLink, orderLinks } from '../appLink.ts'

describe('links the app sends', () => {
  it('are absolute, on the business’s own address', () => {
    expect(appLink('portal.lamodistributor.com', '/drive')).toBe('https://portal.lamodistributor.com/drive')
  })

  it('name an order’s page for each reader, its reference kept safe, the driver’s at its stop on its day', () => {
    const order = { reference: 'A 10/2', locationId: 'loc-1', day: '2026-12-03' }
    expect(orderLinks('orders.example.com', order)).toEqual({
      chef: 'https://orders.example.com/order/history?order=A%2010%2F2',
      office: 'https://orders.example.com/office/orders/A%2010%2F2',
      driver: 'https://orders.example.com/drive/stops/loc-1?day=2026-12-03',
    })
    expect(orderLinks('orders.example.com', order, false).driver).toBe('https://orders.example.com/drive?day=2026-12-03')
  })

  it.each([
    ['evil.com/', '/drive'],
    ['Portal.example.com', '/drive'],
    ['localhost', '/drive'],
    ['portal.example.com', 'drive'],
    ['portal.example.com', '//evil.com/drive'],
    ['portal.example.com', '/\\evil.com'],
    ['portal.example.com', '/a b'],
  ])('refuse %s with %s, which would leave the app', (host, path) => {
    expect(() => appLink(host, path)).toThrow()
  })
})
