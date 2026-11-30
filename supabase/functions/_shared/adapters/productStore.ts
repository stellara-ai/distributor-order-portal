/**
 * The business's products in Supabase: read with the office person's own rights, saved with the
 * server's key for that person, whose permission to keep products the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import type { ProductValues } from '../core/products.ts'
import type { ProductStore } from '../use-cases/products.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const categoryRows = z.array(z.object({ id: z.string(), name_en: z.string(), name_es: z.string() }))
const productRows = z.array(
  z.object({
    id: z.string(),
    item_code: z.string().nullable(),
    name_en: z.string(),
    name_es: z.string(),
    unit_en: z.string(),
    unit_es: z.string(),
    category_id: z.string(),
    traceability_list: z.boolean(),
    active: z.boolean(),
  }),
)

/** A product as the database functions take it. */
const fields = (product: ProductValues) => ({
  id: product.id ?? null,
  item_code: product.itemCode,
  name_en: product.name.en,
  name_es: product.name.es,
  unit_en: product.unit.en,
  unit_es: product.unit.es,
  ...('id' in product.category ? { category_id: product.category.id } : { category_name: product.category.name }),
  traceability_list: product.traceability,
  active: product.active,
})

export function createProductStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): ProductStore {
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })
  /** Another product has that code, whatever its case: the unique index says so. */
  const taken = <T extends { error: { code?: string } | null }>(answer: T): T => {
    if (answer.error?.code === '23505') throw new RefusedError('invalid', 'code_taken')
    return answer
  }

  return {
    async book() {
      const id = await business()
      const [categories, products] = await Promise.all([
        asPerson.from('categories').select('id, name_en, name_es').eq('business_id', id).order('position').order('name_en'),
        asPerson.from('products').select('id, item_code, name_en, name_es, unit_en, unit_es, category_id, traceability_list, active').eq('business_id', id).order('name_en'),
      ])
      return {
        categories: rowsOf('the categories', categoryRows, categories).map((row) => ({ id: row.id, name: { en: row.name_en, es: row.name_es } })),
        products: rowsOf('the products', productRows, products).map((row) => ({
          id: row.id,
          itemCode: row.item_code,
          name: { en: row.name_en, es: row.name_es },
          unit: { en: row.unit_en, es: row.unit_es },
          categoryId: row.category_id,
          traceability: row.traceability_list,
          active: row.active,
        })),
      }
    },
    async saveProduct(product) {
      const answer = taken(await asServer.rpc('save_product', { ...(await who()), p_product: fields(product) }))
      return z.string().parse(savedBy('Saving the product', answer))
    },
    async importProducts(products) {
      savedBy('Importing the products', taken(await asServer.rpc('import_products', { ...(await who()), p_products: products.map(fields) })))
    },
  }
}
