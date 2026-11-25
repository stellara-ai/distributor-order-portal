import { beforeEach, describe, expect, it, vi } from 'vitest'

import { allRows, createCatalogReader } from '../catalog'

const tables = vi.hoisted(() => ({ rows: {} as Record<string, unknown>, asked: [] as [string, string, unknown][] }))
const createSignedUrls = vi.hoisted(() => vi.fn())
vi.mock('../client', () => {
  function query(table: string) {
    const result = { data: tables.rows[table], error: null }
    const chain: Record<string, unknown> = { then: (done: (value: unknown) => unknown) => Promise.resolve(result).then(done) }
    for (const step of ['select', 'order', 'range']) chain[step] = () => chain
    chain.eq = (column: string, value: unknown) => {
      tables.asked.push([table, column, value])
      return chain
    }
    chain.single = () => Promise.resolve(result)
    return chain
  }
  return { api: () => ({ from: query, storage: { from: () => ({ createSignedUrls }) } }) }
})

const product = { id: 'milk', category_id: 'dairy', name_en: 'Milk', name_es: 'Leche', unit_en: 'Case', unit_es: 'Caja', photo_path: null as string | null }

describe('reading a catalog', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    tables.asked = []
    tables.rows = {
      locations: { business_id: 'b', price_list_id: null, clients: { price_list_id: 'client-list' } },
      categories: [{ id: 'dairy', name_en: 'Dairy', name_es: 'Lácteos' }],
      products: [product, { ...product, id: 'eggs' }],
      price_list_items: [{ product_id: 'milk', price_cents: 1250 }],
    }
    createSignedUrls.mockImplementation(async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://files/${path}` })), error: null }))
  })

  it("uses the client's prices, and leaves a product without one unpriced", async () => {
    const { categories, products } = await createCatalogReader()('kitchen')
    expect(categories).toEqual([{ id: 'dairy', name: { en: 'Dairy', es: 'Lácteos' } }])
    expect(products.map(({ id, unitPrice }) => [id, unitPrice])).toEqual([
      ['milk', 1250],
      ['eggs', null],
    ])
    expect(tables.asked).toContainEqual(['price_list_items', 'price_list_id', 'client-list'])
  })

  it("prefers the location's own prices", async () => {
    tables.rows.locations = { business_id: 'b', price_list_id: 'own-list', clients: { price_list_id: 'client-list' } }
    await createCatalogReader()('kitchen')
    expect(tables.asked).toContainEqual(['price_list_items', 'price_list_id', 'own-list'])
  })

  it('gives a photo the same link until it is about to end', async () => {
    tables.rows.products = [{ ...product, photo_path: 'b/milk.webp' }]
    let now = 0
    const read = createCatalogReader(() => now)
    expect((await read('kitchen')).products[0]?.photo).toBe('https://files/b/milk.webp')
    now = 49 * 60_000
    await read('kitchen')
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    now = 51 * 60_000
    await read('kitchen')
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
  })

  it('is still read when the photos cannot be', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    tables.rows.products = [{ ...product, photo_path: 'b/milk.webp' }]
    createSignedUrls.mockResolvedValue({ data: null, error: new Error('storage') })
    const { products } = await createCatalogReader()('kitchen')
    expect(products[0]).not.toHaveProperty('photo')
  })
})

describe('reading a long list', () => {
  it('asks for pages until one is not full', async () => {
    const page = vi.fn(async (from: number, to: number) => ({ data: Array.from({ length: Math.min(to + 1, 1500) - from }, (_, i) => from + i), error: null }))
    expect(await allRows('the orders', page)).toHaveLength(1500)
    expect(page.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it('fails when a page does', async () => {
    await expect(allRows('the orders', async () => ({ data: null, error: { code: '42501' } }))).rejects.toThrow('Reading the orders failed: 42501')
  })
})
