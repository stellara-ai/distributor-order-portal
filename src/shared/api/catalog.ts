import * as z from 'zod'

import type { Catalog } from '../catalogTypes'
import { api } from './client'
import { createPhotoLinks } from './productPhotos'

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
    // Read by a build made before descriptions too, so a missing one is none.
    description_en: z.string().default(''),
    description_es: z.string().default(''),
    photo_path: z.string().nullable(),
    thumb_path: z.string().nullable().optional(),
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
  const photoLinks = createPhotoLinks(now)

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
          .select('id, category_id, name_en, name_es, unit_en, unit_es, description_en, description_es, photo_path, thumb_path')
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
    // Lists show the small photo; a photo from before the two sizes has only the large one.
    const small = (row: (typeof listed)[number]) => row.thumb_path ?? row.photo_path
    const links = await photoLinks(listed.flatMap((row) => (small(row) ? [small(row) as string] : [])))
    const priceOf = new Map(priceRows.parse(prices).map((row) => [row.product_id, row.price_cents]))
    return {
      categories: categoryRows.parse(categories).map(({ id, name_en: en, name_es: es }) => ({ id, name: { en, es } })),
      products: listed.map((row) => {
        const path = small(row)
        const photo = path ? links.get(path) : undefined
        return {
          id: row.id,
          name: { en: row.name_en, es: row.name_es },
          unit: { en: row.unit_en, es: row.unit_es },
          ...(row.description_en || row.description_es ? { description: { en: row.description_en || row.description_es, es: row.description_es || row.description_en } } : {}),
          categoryId: row.category_id,
          unitPrice: priceOf.get(row.id) ?? null,
          ...(photo ? { photo } : {}),
        }
      }),
    }
  }
}
