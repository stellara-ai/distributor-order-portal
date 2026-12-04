import { orderRow as savedOrder } from '@core/orderRows'
import type { IsoDate } from '@core/ordering'
import { isPermission, mayOpen, type Permission } from '@core/permissions'
import { onMyScreens } from '@core/routes'
import { outcomes, signatureAhead } from '@core/signing'
import * as z from 'zod'

import { placeOf } from '@/shared/api/business'
import { allRows } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import { createProductPhotoReader } from '@/shared/api/productPhotos'
import { callUseCase } from '@/shared/api/useCase'
import { dayIn } from '@/shared/dates'
import type { DriveLine, DriveOrder } from '../model'
import type { DrivingSource } from './source'

/** How many delivery days after today the driver can look at. */
const DAYS_AHEAD = 2

// A line on the truck keeps one row; read as one or as a list, whichever the database gives.
const loadRow = z
  .union([z.object({ quantity: z.number() }), z.array(z.object({ quantity: z.number() }))])
  .nullable()
  .transform((row) => (Array.isArray(row) ? row[0] : row) ?? undefined)
const itemRow = z.object({
  id: z.string(),
  product_id: z.string().nullable(),
  name_en: z.string(),
  name_es: z.string(),
  unit_en: z.string().nullable(),
  unit_es: z.string().nullable(),
  quantity: z.number(),
  unit_price_cents: z.number().nullable(),
  position: z.number(),
  products: z.object({ categories: z.object({ id: z.string(), name_en: z.string(), name_es: z.string(), position: z.number() }).nullable() }).nullable(),
  order_item_loads: loadRow,
})
const orderRow = z.object({
  reference: z.string(),
  placed_by_name: z.string(),
  placed_by_phone: z.string().nullable(),
  revision: z.number(),
  status: z.enum(['sent', 'confirmed', 'delivered']),
  sent_at: z.string(),
  delivered_at: z.string().nullable(),
  confirmed_at: z.string().nullable(),
  delivery_time: savedOrder.shape.delivery_time,
  locations: z.object({
    id: z.string(),
    name: z.string(),
    address: z.array(z.string()),
    clients: z.object({ name: z.string() }),
    location_contacts: z.array(z.object({ name: z.string(), role: z.string(), phone: z.string().nullable(), active: z.boolean() })),
  }),
  invoices: z.array(z.object({ status: z.string() })),
  deliveries: z.array(z.object({ outcome: z.enum(outcomes), signed_at: z.string() })),
  order_items: z.array(itemRow),
})

const orderColumns =
  'reference, placed_by_name, placed_by_phone, revision, status, sent_at, delivered_at, confirmed_at, delivery_time, ' +
  'locations (id, name, address, clients (name), location_contacts (name, role, phone, active)), ' +
  'invoices (status), deliveries (outcome, signed_at), ' +
  'order_items (id, product_id, name_en, name_es, unit_en, unit_es, quantity, unit_price_cents, position, products (categories (id, name_en, name_es, position)), order_item_loads (quantity))'

function lineFrom(item: z.infer<typeof itemRow>): DriveLine {
  const category = item.products?.categories
  return {
    id: item.id,
    ...(item.product_id ? { productId: item.product_id } : {}),
    name: { en: item.name_en, es: item.name_es },
    ...(item.unit_en && item.unit_es ? { unit: { en: item.unit_en, es: item.unit_es } } : {}),
    ...(category ? { category: { id: category.id, name: { en: category.name_en, es: category.name_es }, position: category.position } } : {}),
    quantity: item.quantity,
    ...(item.order_item_loads ? { loaded: item.order_item_loads.quantity } : {}),
  }
}

function orderFrom(row: z.infer<typeof orderRow>): DriveOrder {
  // Whoever takes deliveries first, then whoever orders.
  const rank = (role: string) => (role === 'receives' ? 0 : role === 'orders' ? 1 : 2)
  const contacts = row.locations.location_contacts
    .filter((contact): contact is typeof contact & { phone: string } => contact.active && Boolean(contact.phone))
    .sort((a, b) => rank(a.role) - rank(b.role))
    .map(({ name, role, phone }) => ({ name, role, phone }))
  return {
    reference: row.reference,
    placedBy: row.placed_by_name,
    ...(row.placed_by_phone ? { placedByPhone: row.placed_by_phone } : {}),
    location: { id: row.locations.id, name: row.locations.name, clientName: row.locations.clients.name, address: row.locations.address, contacts },
    ...(row.delivery_time ? { deliveryTime: row.delivery_time } : {}),
    sentAt: row.sent_at,
    status: row.status,
    invoiced: row.invoices.some(({ status }) => status === 'issued'),
    ...(signatureAhead({
      status: row.status,
      ...(row.confirmed_at ? { confirmedAt: row.confirmed_at } : {}),
      signed: row.deliveries.map(({ outcome, signed_at }) => ({ outcome, signedAt: signed_at })),
    })
      ? { signed: true }
      : {}),
    needsPrice: row.order_items.some((item) => item.quantity > 0 && item.unit_price_cents === null),
    revision: row.revision,
    ...(row.delivered_at ? { deliveredAt: row.delivered_at } : {}),
    lines: [...row.order_items].sort((a, b) => a.position - b.position).map(lineFrom),
  }
}

const stopsAnswer = z.object({ me: z.string(), routed: z.boolean(), everything: z.boolean(), mine: z.array(z.string()), unrouted: z.array(z.string()) })

/** What the person signed in works on that day: their route's kitchens and those on no route, or everything. */
async function myStops(business: string, day: IsoDate) {
  const { data, error } = await api().rpc('my_stops', { p_business: business, p_day: day })
  if (error) throw new Error(`Reading the day's stops failed: ${error.code}`)
  return stopsAnswer.parse(data)
}

/** The driver's screens on the business's own data, read as the signed-in person: the office or a driver. */
export function createSupabaseDriving(): DrivingSource {
  return {
    key: 'supabase',
    async getSession() {
      const { person, business } = await placeOf('staff')
      const held = await api().rpc('my_permissions', { p_business: business.id })
      if (held.error) throw new Error(`Reading what the person may do failed: ${held.error.code}`)
      const permissions = z.array(z.string()).parse(held.data ?? []).filter(isPermission) as Permission[]
      // The office's link shows to whoever may open the office's orders.
      return { person, brand: business.brand, office: mayOpen(permissions, 'orders'), mayInvoice: permissions.includes('orders.invoice') }
    },
    async getDays() {
      const { business } = await placeOf('staff')
      const today = dayIn(new Date(), business.timeZone)
      const rows = await allRows('the delivery days', (from, to) =>
        api().from('orders').select('delivery_date').eq('business_id', business.id).gt('delivery_date', today).in('status', ['sent', 'confirmed']).order('delivery_date').range(from, to),
      )
      const later = [...new Set(z.array(z.object({ delivery_date: z.string() })).parse(rows).map((row) => row.delivery_date))].slice(0, DAYS_AHEAD)
      return { today, days: [today, ...later] }
    },
    async getOrders(day: IsoDate) {
      const { business } = await placeOf('staff')
      const rows = await allRows("the day's orders", (from, to) =>
        api()
          .from('orders')
          .select(orderColumns)
          .eq('business_id', business.id)
          .eq('delivery_date', day)
          .in('status', ['sent', 'confirmed', 'delivered'])
          .order('sent_at')
          .order('id')
          .range(from, to),
      )
      // Only the orders of the driver's route that day, and of kitchens on no route.
      const stops = await myStops(business.id, day)
      return z
        .array(orderRow)
        .parse(rows)
        .map(orderFrom)
        .filter((order) => onMyScreens(order.location.id, stops))
        .map((order) => (stops.routed && stops.unrouted.includes(order.location.id) ? { ...order, location: { ...order.location, unrouted: true } } : order))
    },
    async setLoaded(items, loaded) {
      await callUseCase('orders', 'setLoaded', { items, loaded })
    },
    async getStopOrder(day) {
      const { business } = await placeOf('staff')
      const { me } = await myStops(business.id, day)
      const { data, error } = await api().from('stop_orders').select('location_ids').eq('business_id', business.id).eq('day', day).eq('membership_id', me).maybeSingle()
      if (error) throw new Error(`Reading the stop order failed: ${error.code}`)
      return z.object({ location_ids: z.array(z.string()) }).nullable().parse(data)?.location_ids ?? []
    },
    async setStopOrder(day, locations) {
      await callUseCase('orders', 'setStopOrder', { day, locations })
    },
    productPhotos: (() => {
      const read = createProductPhotoReader()
      return () => read()
    })(),
    async invoiceOrder(reference, revision) {
      await callUseCase('orders', 'invoiceOrder', { reference, revision })
    },
  }
}
