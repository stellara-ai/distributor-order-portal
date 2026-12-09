import { describe, expect, it } from 'vitest'

import { noPack } from '../packs.ts'
import { planPrices, type PriceListDetail, priceTable, readPrice } from '../priceLists.ts'
import type { ProductRecord } from '../products.ts'

const product = (id: string, code: string | null, name: string, active = true): ProductRecord => ({
  id,
  itemCode: code,
  name: { en: name, es: name },
  unit: { en: 'CASE', es: 'CAJA' },
  pack: noPack, packConfirmed: false, description: { en: '', es: '' }, sourceName: null, categoryId: 'c',
  traceability: false,
  active,
})
const apple = product('p-apple', 'P AGFN', 'APPLE')
const pear = product('p-pear', null, 'PEAR')
const old = product('p-old', 'P OLD', 'OLD ONE', false)
const products = [apple, pear, old]
const list: PriceListDetail = { id: 'l1', name: 'Hospitales', isDefault: true, prices: { 'p-apple': 4800 } }

describe('a price as the office types it', () => {
  it('reads dollars and cents, with or without a sign or commas', () => {
    expect(readPrice('48')).toBe(4800)
    expect(readPrice('$12.5')).toBe(1250)
    expect(readPrice('1,234.00')).toBe(123400)
    expect(readPrice('0')).toBe(0)
  })

  it('reads a decimal comma, as Spanish writes it, and thousands written either way', () => {
    expect(readPrice('23,5')).toBe(2350)
    expect(readPrice('23,50')).toBe(2350)
    expect(readPrice('1.234,56')).toBe(123456)
    expect(readPrice('1,234.56')).toBe(123456)
    expect(readPrice('1,234')).toBe(123400)
  })

  it('refuses what is not a price, a negative, or more than any case costs', () => {
    expect(readPrice('abc')).toBeUndefined()
    expect(readPrice('-3')).toBeUndefined()
    expect(readPrice('12.345')).toBeUndefined()
    expect(readPrice('200000')).toBeUndefined()
  })
})

describe('a price list as a spreadsheet', () => {
  it('writes every active product, priced or not, and leaves the inactive out', () => {
    expect(priceTable(products, list)).toEqual([
      ['item_code', 'name_en', 'unit_en', 'price', 'product_id'],
      ['P AGFN', 'APPLE', 'CASE', '48.00', 'p-apple'],
      ['', 'PEAR', 'CASE', '', 'p-pear'],
    ])
  })

  it('changes nothing when the export comes back as it went', () => {
    expect(planPrices(products, list, priceTable(products, list)).changes).toEqual([])
  })

  it('sets a new price, changes one, and takes an emptied one off the list', () => {
    const plan = planPrices(products, list, [
      ['item_code', 'price', 'product_id'],
      ['', '15.98', 'p-pear'],
      ['p agfn', '', ''],
    ])
    expect(plan.counts).toMatchObject({ set: 1, remove: 1 })
    expect(plan.changes).toEqual([
      { productId: 'p-pear', price: 1598 },
      { productId: 'p-apple', price: null },
    ])
  })

  it('refuses a product it cannot find, a price it cannot read, and the same product twice', () => {
    const plan = planPrices(products, list, [
      ['item_code', 'price'],
      ['P NONE', '5'],
      ['P AGFN', 'five'],
      ['P AGFN', '5'],
    ])
    expect(plan.rows.map((row) => row.problems)).toEqual([['unknown_product'], ['bad_price'], ['product_repeated']])
  })

  it('needs the price and the product id or item code', () => {
    expect(planPrices(products, list, [['name_en', 'price'], ['APPLE', '5']]).problems).toEqual(['missing_column'])
    expect(planPrices(products, list, [['price']]).problems).toEqual(['no_rows'])
  })
})
