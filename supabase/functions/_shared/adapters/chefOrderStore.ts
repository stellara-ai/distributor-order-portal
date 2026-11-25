/**
 * The chef's orders in Supabase. Orders are read with the person's own rights, so row-level
 * security decides what they may see; what the rules need and the save itself use the
 * server's key, always for that person.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { deliverySetting } from '../core/deliverySetting.ts'
import type { PastOrder } from '../core/order.ts'
import { RefusedError } from '../core/orderInput.ts'
import { orderColumns, orderFrom, orderRow } from '../core/orderRows.ts'
import type { Weekday } from '../core/ordering.ts'
import type { ChefOrderStore, ChefSave } from '../use-cases/chefOrders.ts'

const weekday = z.custom<Weekday>((day) => Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6)
const locationRow = z.object({
  business_id: z.string(),
  client_id: z.string(),
  price_list_id: z.string().nullable(),
  // A location belongs to its business through its client.
  clients: z.object({
    price_list_id: z.string().nullable(),
    businesses: z.object({ time_zone: z.string(), delivery_weekdays: z.array(weekday), delivery_times: deliverySetting }),
  }),
})
const memberRow = z.object({ name: z.string(), email: z.string(), phone: z.string().nullable() })
const productRows = z.array(z.object({ id: z.string(), name_en: z.string(), name_es: z.string(), unit_en: z.string(), unit_es: z.string() }))
const priceRows = z.array(z.object({ product_id: z.string(), price_cents: z.number() }))

const CHUNK = 200

function rowsOf<T>(what: string, schema: z.ZodType<T>, { data, error }: { data: unknown; error: { code?: string } | null }): T {
  if (error) throw new Error(`Reading ${what} failed: ${error.code}`)
  return schema.parse(data)
}

/** The order's lines as the database saves them, the products first. */
function itemsOf({ lines, requests }: ChefSave['order']) {
  return [
    ...lines.map((line) => ({
      product_id: line.productId,
      name_en: line.name.en,
      name_es: line.name.es,
      unit_en: line.unit.en,
      unit_es: line.unit.es,
      quantity: line.quantity,
      unit_price_cents: line.unitPrice,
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
    })),
  ]
}

export function createChefOrderStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): ChefOrderStore {
  async function location(locationId: string) {
    const result = await asPerson
      .from('locations')
      .select('business_id, client_id, price_list_id, clients (price_list_id, businesses (time_zone, delivery_weekdays, delivery_times))')
      .eq('id', locationId)
      .eq('active', true)
      .maybeSingle()
    return rowsOf('the location', locationRow.nullable(), result)
  }

  async function order(locationId: string, reference: string): Promise<PastOrder | undefined> {
    const result = await asPerson.from('orders').select(orderColumns).eq('location_id', locationId).eq('reference', reference).maybeSingle()
    const row = rowsOf('the order', orderRow.nullable(), result)
    return row ? orderFrom(row) : undefined
  }

  return {
    order,
    async place(locationId) {
      const found = await location(locationId)
      if (!found) return undefined
      // Staff read every location too: only a client's user orders.
      const result = await asPerson
        .from('memberships')
        .select('name, email, phone')
        .eq('user_id', userId)
        .eq('business_id', found.business_id)
        .eq('client_id', found.client_id)
        .eq('role', 'client')
        .is('removed_at', null)
        .maybeSingle()
      const member = rowsOf('the membership', memberRow.nullable(), result)
      if (!member) return undefined
      const { time_zone: timeZone, delivery_weekdays: deliveryWeekdays, delivery_times: deliveryTimes } = found.clients.businesses
      return {
        person: { name: member.name, email: member.email, ...(member.phone ? { phone: member.phone } : {}) },
        today: new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date()),
        deliveryWeekdays,
        deliveryTimes,
      }
    },
    async products(locationId, ids) {
      const found = await location(locationId)
      if (!found) return []
      const priceList = found.price_list_id ?? found.clients.price_list_id
      const read = []
      // A long list of ids would not fit in one address.
      for (let from = 0; from < ids.length; from += CHUNK) {
        const some = ids.slice(from, from + CHUNK)
        const [products, prices] = await Promise.all([
          asPerson.from('products').select('id, name_en, name_es, unit_en, unit_es').eq('business_id', found.business_id).eq('active', true).in('id', some),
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
    },
    async submitted(locationId, submitKey) {
      const result = await asPerson.from('order_submissions').select('orders!inner (reference, location_id)').eq('submit_key', submitKey).eq('orders.location_id', locationId).maybeSingle()
      const row = rowsOf('the send', z.object({ orders: z.object({ reference: z.string() }) }).nullable(), result)
      return row ? order(locationId, row.orders.reference) : undefined
    },
    async save({ action, locationId, submitKey, seen, order: wanted }) {
      const { data, error } = await asServer.rpc('save_chef_order', {
        p_user: userId,
        p_via: via,
        p_action: action,
        p_submit_key: submitKey ?? null,
        p_seen_revision: seen ?? null,
        p_order: {
          location_id: locationId,
          reference: wanted.reference ?? null,
          revision: wanted.revision,
          delivery_date: wanted.deliveryDate,
          moved_from: wanted.moved?.from ?? null,
          moved_at: wanted.moved?.at ?? null,
          delivery_time: wanted.deliveryTime ?? null,
          note: wanted.note,
          chef_change: wanted.chefChange ?? null,
          cancel_request: wanted.cancelRequest ?? null,
          items: itemsOf(wanted),
        },
      })
      if (error) {
        const refusal = (['not_allowed', 'stale', 'closed'] as const).find((code) => code === error.message)
        throw refusal ? new RefusedError(refusal) : new Error(`Saving the order failed: ${error.code}`)
      }
      return z.string().parse(data)
    },
  }
}
