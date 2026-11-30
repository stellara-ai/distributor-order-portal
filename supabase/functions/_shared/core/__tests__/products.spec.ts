import { describe, expect, it } from 'vitest'

import { codeKey, codeTaken, parseCsv, planImport, type ProductBook, productInput, productTable, writeCsv } from '../products.ts'

const produce = '00000000-0000-4000-8000-000000000001'
const bakery = '00000000-0000-4000-8000-000000000002'
const apple = '00000000-0000-4000-7000-000000000001'
const bread = '00000000-0000-4000-7000-000000000002'
const old = '00000000-0000-4000-7000-000000000003'

const book: ProductBook = {
  categories: [
    { id: produce, name: { en: 'Produce', es: 'Frutas y verduras' } },
    { id: bakery, name: { en: 'Bakery', es: 'Panadería' } },
  ],
  products: [
    { id: apple, itemCode: 'P AGFN', name: { en: 'APPLE GRANNY', es: 'MANZANA VERDE' }, unit: { en: '40 LB CASE', es: 'CAJA 40 LB' }, categoryId: produce, traceability: false, active: true },
    { id: bread, itemCode: 'P CB', name: { en: 'CUBAN BREAD', es: 'CUBAN BREAD' }, unit: { en: '', es: '' }, categoryId: bakery, traceability: false, active: true },
    { id: old, itemCode: null, name: { en: 'ROLLO VANILLA', es: 'ROLLO VANILLA' }, unit: { en: '', es: '' }, categoryId: bakery, traceability: false, active: true },
  ],
}

describe('the item code', () => {
  it('is the same whatever its case or spacing', () => {
    expect(codeKey(' p  agfn ')).toBe('P AGFN')
    expect(codeTaken(book, 'p agfn')).toBe(true)
    expect(codeTaken(book, 'p agfn', apple)).toBe(false)
    expect(codeTaken(book, 'P NEW')).toBe(false)
  })
})

describe('a product from the form or an agent', () => {
  const sent = { itemCode: ' P HSN ', name: { en: 'HERB SAGE' }, unit: { en: '1 LB CASE' }, category: { id: produce }, traceability: true, active: true }

  it('takes the English name and unit where the Spanish is left empty', () => {
    const product = productInput.parse(sent)
    expect(product).toMatchObject({ itemCode: 'P HSN', name: { en: 'HERB SAGE', es: 'HERB SAGE' }, unit: { en: '1 LB CASE', es: '1 LB CASE' } })
  })

  it('needs an item code and an English name', () => {
    expect(productInput.safeParse({ ...sent, itemCode: '  ' }).success).toBe(false)
    expect(productInput.safeParse({ ...sent, name: { en: '' } }).success).toBe(false)
    expect(productInput.safeParse({ ...sent, itemCode: 'X'.repeat(31) }).success).toBe(false)
  })

  it('may name a new category', () => {
    expect(productInput.parse({ ...sent, category: { name: 'Herbs' } }).category).toEqual({ name: 'Herbs' })
  })
})

describe('the spreadsheet', () => {
  it('reads what it writes, quotes, commas, accents and line breaks included', () => {
    const rows = [
      ['item_code', 'name_en'],
      ['P "X"', 'PANADERÍA, FRESH'],
      ['P Y', 'TWO\nLINES'],
    ]
    expect(parseCsv(writeCsv(rows))).toEqual(rows)
  })

  it('starts with the mark that makes Excel read accents', () => {
    expect(writeCsv([['a']]).startsWith('﻿')).toBe(true)
  })

  it('never writes a cell a spreadsheet would run as a formula, and reads it back as it was', () => {
    const written = writeCsv([['=SUM(A1)', '+1', '@x']])
    expect(written).toContain("'=SUM(A1)")
    expect(parseCsv(written)).toEqual([['=SUM(A1)', '+1', '@x']])
  })

  it('reads semicolons, as Excel writes in Spanish, and drops empty rows', () => {
    expect(parseCsv('item_code;name_en\r\nP A;APPLE\r\n;\r\n\r\n')).toEqual([
      ['item_code', 'name_en'],
      ['P A', 'APPLE'],
    ])
  })

  it('writes every product with its category and yes or no', () => {
    const [header, ...rows] = productTable(book)
    expect(header).toEqual(['item_code', 'name_en', 'name_es', 'unit_en', 'unit_es', 'category', 'traceability_list', 'active', 'id'])
    expect(rows.map((row) => row[0])).toEqual(['P AGFN', 'P CB', ''])
    expect(rows[0]).toEqual(['P AGFN', 'APPLE GRANNY', 'MANZANA VERDE', '40 LB CASE', 'CAJA 40 LB', 'Produce', 'no', 'yes', apple])
  })
})

describe('importing a spreadsheet', () => {
  it('changes nothing when the export comes back as it went', () => {
    const plan = planImport(book, productTable(book).filter((row) => row[0] !== ''))
    expect(plan.counts).toEqual({ add: 0, change: 0, same: 2, error: 0 })
  })

  it('needs a code on every row, so a product from before gets one as it comes back', () => {
    const plan = planImport(book, productTable(book))
    expect(plan.rows.find((row) => row.line === 4)).toMatchObject({ kind: 'error', problems: ['code_missing'] })
    expect(plan.counts.error).toBe(1)
  })

  it('gives a product from before its code, found by the id the export wrote', () => {
    const plan = planImport(book, [
      ['item_code', 'name_en', 'id'],
      ['P RV', 'ROLLO VANILLA', old],
    ])
    expect(plan.rows[0]).toMatchObject({ kind: 'change', changed: ['itemCode'], values: { id: old, itemCode: 'P RV', category: { id: bakery } } })
  })

  it('finds a product by its code when there is no id, and says what changed', () => {
    const plan = planImport(book, [
      ['Item Code', 'Name EN', 'Traceability List'],
      ['p agfn', 'APPLE GRANNY', 'sí'],
    ])
    expect(plan.rows[0]).toMatchObject({ kind: 'change', changed: ['itemCode', 'traceability'], values: { id: apple, traceability: true } })
  })

  it('keeps what a column left out or a cell left empty does not say', () => {
    const plan = planImport(book, [
      ['item_code', 'name_en', 'unit_en', 'active'],
      ['P AGFN', 'APPLE GRANNY', '40 LB CASE', ''],
    ])
    expect(plan.rows[0]).toMatchObject({ kind: 'same', values: { name: { es: 'MANZANA VERDE' }, unit: { es: 'CAJA 40 LB' }, active: true } })
  })

  it('adds a new product, in a category found by either language or made new', () => {
    const plan = planImport(book, [
      ['item_code', 'name_en', 'category'],
      ['P HSN', 'HERB SAGE', 'frutas y verduras'],
      ['P EGG', 'EGGS', 'Dairy & Eggs'],
      ['P EGW', 'EGGS WHITE', 'dairy & eggs'],
    ])
    expect(plan.counts.add).toBe(3)
    expect(plan.rows[0]?.values).toMatchObject({ category: { id: produce }, name: { es: 'HERB SAGE' }, traceability: false, active: true })
    expect(plan.rows[1]?.values?.category).toEqual({ name: 'Dairy & Eggs' })
    expect(plan.newCategories).toEqual(['Dairy & Eggs'])
  })

  it('refuses what cannot be saved, row by row', () => {
    const plan = planImport(book, [
      ['item_code', 'name_en', 'category', 'active', 'id'],
      ['P NEW', '', 'Produce', '', ''],
      ['P NEW', 'TWICE', 'Produce', '', ''],
      ['P ONE', 'NO CATEGORY', '', '', ''],
      ['P CB', 'APPLE GRANNY', '', '', apple],
      ['P TWO', 'BAD FLAG', 'Produce', 'maybe', ''],
      ['P GONE', 'GONE', 'Produce', '', '00000000-0000-4000-7000-000000000099'],
      ['P AGFN', 'APPLE AGAIN', '', '', ''],
    ])
    expect(plan.rows.map((row) => row.problems)).toEqual([['name_missing'], ['code_repeated'], ['category_missing'], ['code_taken'], ['yes_no'], ['unknown_id'], ['product_repeated']])
    expect(plan.counts.error).toBe(7)
  })

  it('needs the code and English name columns, and some rows', () => {
    expect(planImport(book, [['name_en'], ['X']]).problems).toEqual(['missing_column'])
    expect(planImport(book, [['item_code', 'name_en']]).problems).toEqual(['no_rows'])
    expect(planImport(book, []).problems).toEqual(['no_rows'])
  })
})
