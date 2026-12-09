import { describe, expect, it, vi } from 'vitest'

import { noPack } from '../../core/packs.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { type ProductBook, productTable } from '../../core/products.ts'
import { importProducts, type ProductStore, saveProduct, setProductPhoto } from '../products.ts'

const produce = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const apple = '3f1d2c4e-1111-4c51-9b8b-1f0e8f8f2a11'
const pear = '9a8b7c6d-2222-4c51-9b8b-1f0e8f8f2a12'

const book: ProductBook = {
  categories: [{ id: produce, name: { en: 'Produce', es: 'Frutas' } }],
  products: [
    { id: apple, itemCode: 'P AGFN', name: { en: 'APPLE', es: 'MANZANA' }, unit: { en: 'Case', es: 'Caja' }, pack: { ...noPack, sellUnit: 'case' }, packConfirmed: true, description: { en: '', es: '' }, sourceName: null, categoryId: produce, traceability: false, active: true },
    { id: pear, itemCode: null, name: { en: 'PEAR', es: 'PERA' }, unit: { en: '', es: '' }, pack: noPack, packConfirmed: false, description: { en: '', es: '' }, sourceName: null, categoryId: produce, traceability: false, active: true },
  ],
}

function store(overrides: Partial<ProductStore> = {}): ProductStore {
  return {
    book: vi.fn(async () => book),
    saveProduct: vi.fn(async () => pear),
    importProducts: vi.fn(async () => undefined),
    keepPhoto: vi.fn(async (_id: string, size: string, _bytes: Uint8Array, type: string) => `biz/${apple}/new-${size}.${type}`),
    setPhoto: vi.fn(async () => ['biz/old-large.webp']),
    removePhotos: vi.fn(async () => undefined),
    ...overrides,
  }
}

const refusal = (failure: unknown) => (failure instanceof RefusedError ? failure.refusal : failure)
const sage = { itemCode: 'P HSN', name: { en: 'SAGE' }, unit: { en: '1 LB' }, category: { id: produce }, traceability: true, active: true }

describe('keeping the products', () => {
  it('adds a product with its Spanish taken from the English when left empty', async () => {
    const products = store()
    expect(await saveProduct(products, sage)).toEqual({ id: pear })
    expect(products.saveProduct).toHaveBeenCalledWith({ itemCode: 'P HSN', name: { en: 'SAGE', es: 'SAGE' }, unit: { en: '1 LB', es: '1 LB' }, category: { id: produce }, traceability: true, active: true })
  })

  it('gives a product from before its code', async () => {
    const products = store()
    await saveProduct(products, { ...sage, id: pear, itemCode: 'P PR' })
    expect(products.saveProduct).toHaveBeenCalledWith(expect.objectContaining({ id: pear, itemCode: 'P PR' }))
  })

  it('refuses a code another product has, whatever its case, a missing code, and a product or category not the business’s', async () => {
    const products = store()
    expect(await saveProduct(products, { ...sage, itemCode: 'p agfn' }).catch(refusal)).toBe('invalid')
    expect(await saveProduct(products, { ...sage, itemCode: '' }).catch(refusal)).toBe('invalid')
    expect(await saveProduct(products, { ...sage, id: '00000000-0000-4000-8000-000000000009' }).catch(refusal)).toBe('not_allowed')
    expect(await saveProduct(products, { ...sage, category: { id: '00000000-0000-4000-8000-000000000009' } }).catch(refusal)).toBe('invalid')
    expect(products.saveProduct).not.toHaveBeenCalled()
  })

  it('keeps its own code when changed', async () => {
    const products = store()
    await saveProduct(products, { ...sage, id: apple, itemCode: 'P AGFN' })
    expect(products.saveProduct).toHaveBeenCalled()
  })
})

describe('bringing a spreadsheet back', () => {
  it('saves what it adds and changes, all together, and counts what it leaves', async () => {
    const products = store()
    const table = [
      ['item_code', 'name_en', 'category', 'id'],
      ['P AGFN', 'APPLE', '', apple],
      ['P PR', 'PEAR', '', pear],
      ['P HSN', 'SAGE', 'Produce', ''],
    ]
    expect(await importProducts(products, { table })).toEqual({ added: 1, changed: 1, same: 1 })
    expect(products.importProducts).toHaveBeenCalledWith([expect.objectContaining({ id: pear, itemCode: 'P PR' }), expect.objectContaining({ itemCode: 'P HSN', category: { id: produce } })])
  })

  it('saves nothing the second time the same file comes back', async () => {
    const products = store()
    const table = productTable(book).filter((row) => row[0] !== '')
    expect(await importProducts(products, { table })).toEqual({ added: 0, changed: 0, same: 1 })
    expect(products.importProducts).not.toHaveBeenCalled()
  })

  it('saves nothing while any row has a problem', async () => {
    const products = store()
    const table = [
      ['item_code', 'name_en', 'category'],
      ['P HSN', 'SAGE', 'Produce'],
      ['', 'NO CODE', 'Produce'],
    ]
    expect(await importProducts(products, { table }).catch(refusal)).toBe('invalid')
    expect(products.importProducts).not.toHaveBeenCalled()
  })
})

const encode = (bytes: number[]) => btoa(String.fromCharCode(...bytes))
const webp = encode([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1, 2, 3])
const jpeg = encode([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const png = encode([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])

describe('a product\u2019s photo', () => {
  it('keeps both sizes, records them, and removes the files they replace', async () => {
    const products = store()
    expect(await setProductPhoto(products, { productId: apple, large: webp, thumb: jpeg })).toEqual({ productId: apple, photo: { large: `biz/${apple}/new-large.webp`, thumb: `biz/${apple}/new-thumb.jpg` } })
    expect(products.setPhoto).toHaveBeenCalledWith(apple, { large: `biz/${apple}/new-large.webp`, thumb: `biz/${apple}/new-thumb.jpg` })
    expect(products.removePhotos).toHaveBeenCalledWith(['biz/old-large.webp'])
  })

  it('takes a photo off', async () => {
    const products = store()
    expect(await setProductPhoto(products, { productId: apple, remove: true })).toEqual({ productId: apple, photo: null })
    expect(products.setPhoto).toHaveBeenCalledWith(apple, null)
    expect(products.removePhotos).toHaveBeenCalledWith(['biz/old-large.webp'])
  })

  it('refuses what is not a WebP or JPEG, whatever it is called, and a file too heavy for its size', async () => {
    const products = store()
    expect(await setProductPhoto(products, { productId: apple, large: png, thumb: jpeg }).catch(refusal)).toBe('invalid')
    expect(await setProductPhoto(products, { productId: apple, large: 'not base64!', thumb: jpeg }).catch(refusal)).toBe('invalid')
    const heavy = encode([0xff, 0xd8, 0xff, ...new Array(90_000).fill(1)])
    expect(await setProductPhoto(products, { productId: apple, large: webp, thumb: heavy }).catch(refusal)).toBe('invalid')
    expect(products.keepPhoto).not.toHaveBeenCalled()
  })

  it('removes the files it just kept when the product cannot take them', async () => {
    const products = store({ setPhoto: vi.fn(async () => Promise.reject(new RefusedError('not_allowed'))) })
    expect(await setProductPhoto(products, { productId: apple, large: webp, thumb: webp }).catch(refusal)).toBe('not_allowed')
    expect(products.removePhotos).toHaveBeenCalledWith([`biz/${apple}/new-large.webp`, `biz/${apple}/new-thumb.webp`])
  })
})
