import { describe, expect, it, vi } from 'vitest'

import { noPack } from '../../core/packs.ts'
import { RefusedError } from '../../core/orderInput.ts'
import type { ProductRecord } from '../../core/products.ts'
import { assignPriceList, importPrices, type PriceStore, savePriceList, setPrices } from '../priceLists.ts'

const list = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const apple = '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11'
const pear = '9a8b7c6d-2222-4c51-9b8b-1f0e8f8f2a12'
const client = '9a8b7c6d-3333-4c51-9b8b-1f0e8f8f2a13'
const refusal = (failure: unknown) => (failure instanceof RefusedError ? failure.refusal : failure)
const product = (id: string, name: string): ProductRecord => ({ id, itemCode: null, name: { en: name, es: name }, unit: { en: '', es: '' }, pack: noPack, packConfirmed: false, description: { en: '', es: '' }, sourceName: null, categoryId: 'c', traceability: false, active: true })

function store(overrides: Partial<PriceStore> = {}): PriceStore {
  return {
    lists: vi.fn(async () => []),
    list: vi.fn(async () => ({ id: list, name: 'Hospitales', isDefault: true, prices: { [apple]: 4800 } })),
    products: vi.fn(async () => [product(apple, 'APPLE'), product(pear, 'PEAR')]),
    saveList: vi.fn(async () => list),
    removeList: vi.fn(async () => undefined),
    setPrices: vi.fn(async () => undefined),
    assign: vi.fn(async () => undefined),
    ...overrides,
  }
}

describe('price lists', () => {
  it('makes a list, or a copy of another, with its name trimmed', async () => {
    const prices = store()
    await savePriceList(prices, { name: '  Hotels ', copyFrom: list, isDefault: false })
    expect(prices.saveList).toHaveBeenCalledWith({ name: 'Hotels', copyFrom: list, isDefault: false })
    expect(await savePriceList(prices, { id: list, name: 'X', copyFrom: list, isDefault: false }).catch(refusal)).toBe('invalid')
  })

  it('sets a price or takes a product off, each product once, never a negative or a fraction of a cent', async () => {
    const prices = store()
    expect(await setPrices(prices, { listId: list, changes: [{ productId: pear, price: 1598 }, { productId: apple, price: null }] })).toEqual({ changed: 2 })
    expect(await setPrices(prices, { listId: list, changes: [{ productId: pear, price: -1 }] }).catch(refusal)).toBe('invalid')
    expect(await setPrices(prices, { listId: list, changes: [{ productId: pear, price: 1.5 }] }).catch(refusal)).toBe('invalid')
    expect(await setPrices(prices, { listId: list, changes: [{ productId: pear, price: 1 }, { productId: pear, price: 2 }] }).catch(refusal)).toBe('invalid')
  })

  it('brings back a spreadsheet, planned again on the server, all or nothing', async () => {
    const prices = store()
    const table = [
      ['price', 'product_id'],
      ['15.98', pear],
      ['48.00', apple],
    ]
    expect(await importPrices(prices, { listId: list, table })).toEqual({ set: 1, removed: 0, same: 1 })
    expect(prices.setPrices).toHaveBeenCalledWith(list, [{ productId: pear, price: 1598 }])
    expect(await importPrices(prices, { listId: list, table: [['price', 'product_id'], ['nope', pear]] }).catch(refusal)).toBe('invalid')
  })

  it('gives a client a list, and a location its own or its client’s', async () => {
    const prices = store()
    await assignPriceList(prices, { clientId: client, listId: list })
    expect(prices.assign).toHaveBeenCalledWith({ clientId: client }, list)
    await assignPriceList(prices, { locationId: client, listId: null })
    expect(prices.assign).toHaveBeenLastCalledWith({ locationId: client }, null)
    expect(await assignPriceList(prices, { clientId: client, listId: null }).catch(refusal)).toBe('invalid')
  })
})
