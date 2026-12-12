import { featuresInForce, keptFeatures } from '@core/customerFeatures'
import { asked, StaleOrderError } from '@core/chefChanges'
import { RefusedError } from '@core/orderInput'
import { usualFromHistory } from '@core/usual'
import * as z from 'zod'

import { placeOf } from '@/shared/api/business'
import { allRows, createCatalogReader } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import { fileLink } from '@/shared/api/files'
import { readOrderHistory } from '@/shared/api/orderHistory'
import { callUseCase } from '@/shared/api/useCase'
import { isIssuedHere, orderColumns, orderFrom, orderRow, signedColumns } from '@core/orderRows'
import { exportForCustomer } from './customerExport'
import { createSupabaseFavorites } from './supabaseFavorites'
import { maySign, signatureAhead } from '@core/signing'
import { dayIn } from '@/shared/dates'
import type { LocationMay, OfficeShown, PastOrder } from '../model'
import type { OrderingSource } from './source'

const locationMoney = z
  .object({
    owedCents: z.number(),
    overdueCents: z.number(),
    invoices: z.array(z.object({ reference: z.string(), status: z.enum(['unpaid', 'partly_paid', 'paid']), owedCents: z.number(), dueOn: z.string(), daysOverdue: z.number() })),
  })
  .nullable()
import { customerView } from '@/shared/customerView'

const locationRows = z.array(z.object({ id: z.string(), name: z.string(), clients: z.object({ name: z.string() }) }))
const submissionRow = z.object({ orders: orderRow })

const locationOf = z.object({ reference: z.string(), locationId: z.string() })
const roleRow = z.object({ permissions: z.array(z.string()) })
const heldRows = z.array(
  z.object({
    roles: roleRow,
    membership_locations: z.array(z.object({ location_id: z.string(), roles: roleRow.nullable() })),
  }),
)

/** What the person may do at each of these locations: their role held there, else their own. */
async function mayAt(clientId: string | null, locationIds: string[]): Promise<Record<string, LocationMay>> {
  const { data: signedIn } = await api().auth.getSession()
  const userId = signedIn.session?.user.id
  if (!userId || !clientId) return {}
  const { data, error } = await api()
    .from('memberships')
    // Each link to roles named: memberships reach roles directly and through their locations.
    .select('roles!memberships_role_id_business_id_fkey (permissions), membership_locations (location_id, roles!membership_locations_role_id_business_id_fkey (permissions))')
    .eq('user_id', userId)
    .eq('client_id', clientId)
    .is('removed_at', null)
    .limit(1)
  if (error) throw new Error(`Reading what the person may do failed: ${error.code}`)
  const [mine] = heldRows.parse(data)
  if (!mine) return {}
  return Object.fromEntries(
    locationIds.map((id) => {
      const held = mine.membership_locations.find((place) => place.location_id === id)?.roles?.permissions ?? mine.roles.permissions
      return [id, { place: held.includes('orders.place'), change: held.includes('orders.change') }]
    }),
  )
}

/**
 * The chef's screens on the business's own data, read as the signed-in person. Someone in the office
 * seeing a location as a customer (`customerView`) reads it through the office's own rights: that
 * location alone, nothing to place, change or sign there.
 */
const officeShownRow = z.object({ products_changed: z.boolean(), day_changed: z.boolean(), kept: z.boolean() })

/** What of the office's work each location's people see: the same switches as its history (`customer_events`). */
async function officeShownAt(locationIds: readonly string[]): Promise<Record<string, OfficeShown>> {
  const read = await Promise.all(
    locationIds.map(async (id) => {
      const { data, error } = await api().rpc('customer_events', { p_location: id })
      if (error) throw new Error(`Reading what the office's changes show failed: ${error.code}`)
      const row = officeShownRow.parse(data)
      return [id, { products: row.products_changed, day: row.day_changed, kept: row.kept }] as const
    }),
  )
  return Object.fromEntries(read)
}

export function createSupabaseOrdering(): OrderingSource {
  const readCatalog = createCatalogReader()
  const viewing = customerView()
  /** The business and the person: the office's while it sees as a customer. */
  const place = () => placeOf(viewing ? 'staff' : 'client')

  async function history(locationId: string): Promise<PastOrder[]> {
    const [{ clientSigning, business }, rows] = await Promise.all([
      place(),
      allRows('the orders', (from, to) =>
      api().from('orders').select(`${orderColumns}, ${signedColumns}`).eq('location_id', locationId).order('sent_at', { ascending: false }).order('id').range(from, to),
      ),
    ])
    const today = dayIn(new Date(), business.timeZone)
    return z.array(orderRow).parse(rows).map((row) => {
      const order = orderFrom(row)
      const signedEarly = signatureAhead(order) !== undefined
      const may = maySign({ status: order.status, issued: isIssuedHere(row), deliveryDate: order.deliveryDate, signedEarly }, { role: 'client', clientSigning, today })
      return may === 'nothing' || viewing ? order : { ...order, maySign: true }
    })
  }

  /** The server saves it; the order is then read as any other. */
  async function saved(action: string, input: unknown): Promise<PastOrder> {
    try {
      const order = locationOf.parse(await callUseCase('orders', action, input))
      const { data, error } = await api().from('orders').select(orderColumns).eq('location_id', order.locationId).eq('reference', order.reference).single()
      if (error) throw new Error(`Reading the saved order failed: ${error.code}`)
      return orderFrom(orderRow.parse(data))
    } catch (error) {
      if (error instanceof RefusedError && error.refusal === 'stale') throw new StaleOrderError()
      throw error
    }
  }

  return {
    key: 'supabase',
    async getSession() {
      const { clientId, business, person, productLook } = await place()
      const asked = api().from('locations').select('id, name, clients (name)')
      const { data, error } = await (viewing ? asked.eq('id', viewing.locationId) : asked.eq('client_id', clientId ?? '').eq('active', true)).order('name')
      if (error) throw new Error(`Reading the locations failed: ${error.code}`)
      const locations = locationRows.parse(data).map(({ id, name, clients }) => ({ id, name, clientName: clients.name }))
      // The same for every location: they are one client's.
      const [first] = locations
      const allowed = first ? await api().rpc('location_features', { p_location: first.id }) : { data: null, error: null }
      if (allowed.error) throw new Error(`Reading what the business lets you use failed: ${allowed.error.code}`)
      const shown = await officeShownAt(locations.map((one) => one.id))
      return {
        brand: business.brand,
        person,
        locations,
        mayAt: viewing ? Object.fromEntries(locations.map((one) => [one.id, { place: false, change: false }])) : await mayAt(clientId, locations.map((one) => one.id)),
        deliveryWeekdays: business.deliveryWeekdays,
        deliveryTimes: business.deliveryTimes,
        today: dayIn(new Date(), business.timeZone),
        cutoff: business.cutoff,
        productLook,
        features: featuresInForce(keptFeatures(allowed.data)),
        officeShown: shown,
      }
    },
    getCatalog: readCatalog,
    async getUsual(locationId) {
      const [{ business }, orders] = await Promise.all([place(), history(locationId)])
      return usualFromHistory(
        // What the chef asked for, never what the office made of it.
        orders
          .filter((order) => order.status !== 'canceled')
          .map((order) => ({
            orderedOn: dayIn(order.sentAt, business.timeZone),
            lines: order.lines.map((line) => ({ productId: line.productId, quantity: asked(line) })),
          })),
        dayIn(new Date(), business.timeZone),
      )
    },
    getHistory: history,
    // Row-level security shows only orders at this person's locations, so another's comes back as none.
    async locationOfOrder(reference) {
      const { data, error } = await api().from('orders').select('location_id').eq('reference', reference).limit(1)
      if (error) throw new Error(`Finding the order's location failed: ${error.code}`)
      return z.array(z.object({ location_id: z.string() })).parse(data)[0]?.location_id ?? null
    },
    signatureLink: (path) => fileLink('delivery-proofs', path),
    orderHistory: readOrderHistory,
    invoiceLink: (path) => fileLink('invoices', path),
    async locationMoney(locationId) {
      const { data, error } = await api().rpc('location_money', { p_location: locationId })
      if (error) throw new Error(`Reading the location's balance failed: ${error.code}`)
      return locationMoney.parse(data)
    },
    exportForCustomer,
    ...createSupabaseFavorites(),
    async setProductLook(look) {
      await callUseCase('orders', 'setProductLook', { look })
    },
    async findSubmitted(submitKey) {
      const { data, error } = await api().from('order_submissions').select(`orders (${orderColumns})`).eq('submit_key', submitKey).maybeSingle()
      if (error) throw new Error(`Asking for the order failed: ${error.code}`)
      return data === null ? null : orderFrom(submissionRow.parse(data).orders)
    },
    submitOrder: (submission) => saved('submitOrder', submission),
    changeOrder: (change) => saved('changeOrder', change),
    askToCancel: (ask) => saved('askToCancel', ask),
  }
}
