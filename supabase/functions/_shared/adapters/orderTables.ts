/** What the chef's and the office's order stores read and write the same way. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import type { PastOrder } from '../core/order.ts'
import { orderColumns, orderFrom, orderRow } from '../core/orderRows.ts'
import type { EditableLine } from '../core/orderChanges.ts'
import { type Refusal, refusals, RefusedError } from '../core/orderInput.ts'
import type { PricedProduct } from '../use-cases/chefOrders.ts'

const productRows = z.array(z.object({ id: z.string(), name_en: z.string(), name_es: z.string(), unit_en: z.string(), unit_es: z.string() }))
const priceRows = z.array(z.object({ product_id: z.string(), price_cents: z.number() }))

/** A long list of ids would not fit in one address. */
const CHUNK = 200

export interface Answer {
  data: unknown
  error: { code?: string; message?: string } | null
}

export function rowsOf<T>(what: string, schema: z.ZodType<T>, { data, error }: Answer): T {
  if (error) throw new Error(`Reading ${what} failed: ${error.code}`)
  return schema.parse(data)
}

/** What a saving function gave back, or its refusal. What else the database said is not repeated. */
export function savedBy(what: string, { data, error }: Answer): unknown {
  if (!error) return data
  const refusal: Refusal | undefined = refusals.find((code) => code === error.message)
  throw refusal ? new RefusedError(refusal) : new Error(`${what} failed: ${error.code}`)
}

/** Read with the person's own rights. The filter names one order. */
export async function readOrder(asPerson: SupabaseClient, filter: Record<string, string>): Promise<PastOrder | undefined> {
  const row = rowsOf('the order', orderRow.nullable(), await asPerson.from('orders').select(orderColumns).match(filter).maybeSingle())
  return row ? orderFrom(row) : undefined
}

/** The business's active products among these, at a price list's prices. */
export async function readProducts(asPerson: SupabaseClient, businessId: string, priceList: string | null, ids: string[]): Promise<PricedProduct[]> {
  const read: PricedProduct[] = []
  for (let from = 0; from < ids.length; from += CHUNK) {
    const some = ids.slice(from, from + CHUNK)
    const [products, prices] = await Promise.all([
      asPerson.from('products').select('id, name_en, name_es, unit_en, unit_es').eq('business_id', businessId).eq('active', true).in('id', some),
      priceList === null
        ? { data: [], error: null }
        : asPerson.from('price_list_items').select('product_id, price_cents').eq('price_list_id', priceList).in('product_id', some),
    ])
    const priceOf = new Map(rowsOf('the prices', priceRows, prices).map((row) => [row.product_id, row.price_cents]))
    for (const row of rowsOf('the products', productRows, products)) {
      read.push({
        productId: row.id,
        name: { en: row.name_en, es: row.name_es },
        unit: { en: row.unit_en, es: row.unit_es },
        unitPrice: priceOf.get(row.id) ?? null,
      })
    }
  }
  return read
}

function officeMarks({ change, added }: EditableLine) {
  return {
    original_quantity: change?.originalQuantity ?? null,
    removal_reason: change?.reason ?? null,
    changed_at: change?.changedAt ?? null,
    added_at: added?.at ?? null,
    substitutes: added?.substitutes ?? null,
  }
}

/** The order's lines as the database saves them, the products first. */
export function itemsOf({ lines, requests }: Pick<PastOrder, 'lines' | 'requests'>) {
  return [
    ...lines.map((line) => ({
      product_id: line.productId,
      name_en: line.name.en,
      name_es: line.name.es,
      unit_en: line.unit.en,
      unit_es: line.unit.es,
      quantity: line.quantity,
      unit_price_cents: line.unitPrice,
      ...officeMarks(line),
    })),
    ...requests.map((request) => ({
      id: request.id,
      product_id: null,
      name_en: request.text,
      name_es: request.text,
      unit_en: '',
      unit_es: '',
      quantity: request.quantity,
      unit_price_cents: request.unitPrice ?? null,
      ...officeMarks(request),
    })),
  ]
}
