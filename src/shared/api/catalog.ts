import * as z from 'zod'

import type { Catalog } from '../catalogTypes'
import { api } from './client'

const PHOTO_LINK_SECONDS = 3600
/** A link is given out again until ten minutes before it ends, so a list read again does not load its photos again. */
const PHOTO_REUSE_MS = (PHOTO_LINK_SECONDS - 600) * 1000

const locationRow = z.object({ business_id: z.string(), price_list_id: z.string().nullable(), clients: z.object({ price_list_id: z.string().nullable() }) })
const categoryRows = z.array(z.object({ id: z.string(), name_en: z.string(), name_es: z.string() }))
const productRows = z.array(
  z.object({
    id: z.string(),
    category_id: z.string(),
    name_en: z.string(),
    name_es: z.string(),
    unit_en: z.string(),
    unit_es: z.string(),
    photo_path: z.string().nullable(),
  }),
)
const priceRows = z.array(z.object({ product_id: z.string(), price_cents: z.number() }))

/** The server answers at most this many rows at once, so a longer list is read in pages. */
const PAGE = 1000

interface Page {
  data: unknown
  error: { code: string } | null
}

/** Every row of a list. `page` must order its rows, or a row could be missed between pages. */
export async function allRows(what: string, page: (from: number, to: number) => PromiseLike<Page>): Promise<unknown[]> {
  const rows: unknown[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(`Reading ${what} failed: ${error.code}`)
    const found = z.array(z.unknown()).parse(data)
    rows.push(...found)
    if (found.length < PAGE) return rows
  }
}

/** Reads a location's catalog at its own prices, or its client's. Keeps the photo links it was given. */
export function createCatalogReader(now: () => number = Date.now) {
  const links = new Map<string, { url: string; until: number }>()

  async function photoLinks(paths: string[]): Promise<void> {
    const wanted = paths.filter((path) => (links.get(path)?.until ?? 0) <= now())
    if (wanted.length === 0) return
    const { data, error } = await api().storage.from('product-photos').createSignedUrls(wanted, PHOTO_LINK_SECONDS)
    // A list without photos still takes an order.
    if (error) return console.error('Reading the product photos failed', error)
    for (const { path, signedUrl } of data) if (path && signedUrl) links.set(path, { url: signedUrl, until: now() + PHOTO_REUSE_MS })
  }

  return async (locationId: string): Promise<Catalog> => {
    const { data, error } = await api().from('locations').select('business_id, price_list_id, clients (price_list_id)').eq('id', locationId).single()
    if (error) throw new Error(`Reading the location failed: ${error.code}`)
    const location = locationRow.parse(data)
    const priceList = location.price_list_id ?? location.clients.price_list_id
    const [categories, products, prices] = await Promise.all([
      allRows('the categories', (from, to) =>
        api().from('categories').select('id, name_en, name_es').eq('business_id', location.business_id).order('position').order('id').range(from, to),
      ),
      allRows('the products', (from, to) =>
        api()
          .from('products')
          .select('id, category_id, name_en, name_es, unit_en, unit_es, photo_path')
          .eq('business_id', location.business_id)
          .eq('active', true)
          .order('name_en')
          .order('id')
          .range(from, to),
      ),
      priceList === null
        ? []
        : allRows('the prices', (from, to) =>
            api().from('price_list_items').select('product_id, price_cents').eq('price_list_id', priceList).order('product_id').range(from, to),
          ),
    ])
    const listed = productRows.parse(products)
    await photoLinks(listed.flatMap(({ photo_path: path }) => (path ? [path] : [])))
    const priceOf = new Map(priceRows.parse(prices).map((row) => [row.product_id, row.price_cents]))
    return {
      categories: categoryRows.parse(categories).map(({ id, name_en: en, name_es: es }) => ({ id, name: { en, es } })),
      products: listed.map((row) => {
        const photo = row.photo_path ? links.get(row.photo_path)?.url : undefined
        return {
          id: row.id,
          name: { en: row.name_en, es: row.name_es },
          unit: { en: row.unit_en, es: row.unit_es },
          categoryId: row.category_id,
          unitPrice: priceOf.get(row.id) ?? null,
          ...(photo ? { photo } : {}),
        }
      }),
    }
  }
}
