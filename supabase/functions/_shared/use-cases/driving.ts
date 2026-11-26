/**
 * The driver's actions: putting order lines on the truck or taking them off, and invoicing an
 * order at the door where the business allows it. The screen and an AI agent ("I loaded the
 * tomatoes", "invoice Coral Gables") call the same ones. Only the business's own people may,
 * which the database checks again.
 */

import * as z from 'zod'

import { assertSeen } from '../core/chefChanges.ts'
import { assertInvoiceable, NotInvoiceableError, waitsForPrice } from '../core/invoicing.ts'
import type { PastOrder } from '../core/order.ts'
import { confirmInput, RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'
import { refusing } from './officeOrders.ts'

export interface DriverStore {
  /** Marks the lines loaded with their quantity now, or takes the mark off. Gives how many changed. */
  setLoaded(items: string[], loaded: boolean): Promise<number>
  /** One of the business's orders; undefined when the person cannot read it. */
  order(reference: string): Promise<PastOrder | undefined>
  /** Invoices it as it was seen. The database refuses a driver whose business does not allow it. */
  invoice(reference: string, revision: number): Promise<void>
  /** Keeps the order of the day's stops, as location ids. */
  setStopOrder(day: string, locations: string[]): Promise<void>
}

const loadInput = z.object({
  items: z.array(z.uuid()).min(1).max(1000),
  loaded: z.boolean(),
})

const stopOrderInput = z.object({
  day: z.iso.date(),
  locations: z.array(z.uuid()).max(500),
})

/** The driver's order for the day's stops, dragged into place or said to an agent. Saving it again changes nothing. */
export async function setStopOrder(store: DriverStore, input: unknown): Promise<{ day: string }> {
  const { day, locations } = parsed(stopOrderInput, input)
  await store.setStopOrder(day, [...new Set(locations)])
  return { day }
}

/** Safe to repeat: a line already as asked stays as it is. */
export async function setLoaded(store: DriverStore, input: unknown): Promise<{ changed: number }> {
  const { items, loaded } = parsed(loadInput, input)
  return { changed: await store.setLoaded([...new Set(items)], loaded) }
}

/**
 * Invoices one order from the driver's screen, as the office would, and one thing more: every
 * line must have its price, since only the office sets prices. Doing it again changes nothing.
 */
export async function invoiceOrder(store: DriverStore, input: unknown): Promise<{ reference: string }> {
  const { reference, revision } = parsed(confirmInput, input)
  const order = await store.order(reference)
  if (!order) throw new RefusedError('not_allowed')
  if (order.status === 'sent') {
    refusing(() => {
      assertSeen(order, revision)
      assertInvoiceable(order)
      if (waitsForPrice(order)) throw new NotInvoiceableError('A line has no price yet.')
    })
  }
  await store.invoice(reference, revision)
  return { reference }
}
