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
import { maySign } from '@core/signing'
import { dayIn } from '@/shared/dates'
import type { PastOrder } from '../model'
import type { OrderingSource } from './source'

const locationRows = z.array(z.object({ id: z.string(), name: z.string(), clients: z.object({ name: z.string() }) }))
const submissionRow = z.object({ orders: orderRow })

const locationOf = z.object({ reference: z.string(), locationId: z.string() })

/** The chef's screens on the business's own data, read as the signed-in person. */
export function createSupabaseOrdering(): OrderingSource {
  const readCatalog = createCatalogReader()

  async function history(locationId: string): Promise<PastOrder[]> {
    const [{ clientSigning, business }, rows] = await Promise.all([
      placeOf('client'),
      allRows('the orders', (from, to) =>
      api().from('orders').select(`${orderColumns}, ${signedColumns}`).eq('location_id', locationId).order('sent_at', { ascending: false }).order('id').range(from, to),
      ),
    ])
    const today = dayIn(new Date(), business.timeZone)
    return z.array(orderRow).parse(rows).map((row) => {
      const order = orderFrom(row)
      const signedEarly = order.signed?.some(({ outcome }) => outcome === 'signed_early') ?? false
      const may = maySign({ status: order.status, issued: isIssuedHere(row), deliveryDate: order.deliveryDate, signedEarly }, { role: 'client', clientSigning, today })
      return may === 'nothing' ? order : { ...order, maySign: true }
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
      const { clientId, business, person } = await placeOf('client')
      const { data, error } = await api().from('locations').select('id, name, clients (name)').eq('client_id', clientId).eq('active', true).order('name')
      if (error) throw new Error(`Reading the locations failed: ${error.code}`)
      return {
        brand: business.brand,
        person,
        locations: locationRows.parse(data).map(({ id, name, clients }) => ({ id, name, clientName: clients.name })),
        deliveryWeekdays: business.deliveryWeekdays,
        deliveryTimes: business.deliveryTimes,
        today: dayIn(new Date(), business.timeZone),
      }
    },
    getCatalog: readCatalog,
    async getUsual(locationId) {
      const [{ business }, orders] = await Promise.all([placeOf('client'), history(locationId)])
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
    signatureLink: (path) => fileLink('delivery-proofs', path),
    orderHistory: readOrderHistory,
    invoiceLink: (path) => fileLink('invoices', path),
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
