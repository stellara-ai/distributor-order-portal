/**
 * The prototype's stand-in for the business's orders table, shared by the chef's
 * ordering screens and the office's inbox. It starts from the invented history in
 * `fixtures.ts` and keeps what is sent and confirmed on this device, so an order a
 * chef sends shows in the office inbox, and a confirmation or a change the office
 * makes shows in the chef's history. Prices the office saves for a client price
 * that client's catalog from then on. Every call reads the device's copy afresh, so two screens never disagree.
 * Local and staging builds only; the real orders live in the database.
 */

import { deliveryPeriods, type DeliveryTimeSetting } from '@core/delivery'
import type { Cents } from '@core/money'
import { removalReasons } from '@core/orderChanges'
import { confirmOrder, orderStatuses, undoConfirm } from '@core/orderStatus'
import type { IsoDate } from '@core/ordering'
import * as z from 'zod'

import type { Catalog, PastOrder } from '@/features/ordering/model'
import { buildDataset, type Dataset, type DatasetId } from './fixtures'

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

// v2: the demo data gained order 1050 on 2026-11-21, which orders saved under v1 could already hold.
// v3: every order records who sent it (2026-11-21); orders saved under v2 do not.
const storageKey = 'order-portal.prototype-orders.v3'

const localized = z.object({ en: z.string(), es: z.string() })
const change = z.object({
  originalQuantity: z.number(),
  reason: z.enum(removalReasons).optional(),
  changedAt: z.string(),
})
const timeRange = { from: z.string(), to: z.string() }
const deliveryTimeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('period'), period: z.enum(deliveryPeriods), ...timeRange }),
  z.object({ kind: z.literal('exact'), at: z.string() }),
])
const offeredRange = z.object({ offered: z.boolean(), ...timeRange })
const deliveryTimesSchema = z.object({
  periods: z.object({ morning: offeredRange, afternoon: offeredRange, evening: offeredRange }),
  exact: offeredRange,
})
const added = z.object({ at: z.string(), substitutes: z.string().optional() })
const requestSchema = z.object({
  id: z.string(),
  text: z.string(),
  quantity: z.number(),
  unitPrice: z.number().nullable().optional(),
  change: change.optional(),
  added: added.optional(),
})
const lineSchema = z.object({
  productId: z.string(),
  name: localized,
  unit: localized,
  unitPrice: z.number().nullable(),
  quantity: z.number(),
  change: change.optional(),
  added: added.optional(),
})
const contents = {
  deliveryDate: z.string(),
  moved: z.object({ from: z.string(), at: z.string() }).optional(),
  deliveryTime: deliveryTimeSchema.optional(),
  note: z.string(),
  requests: z.array(requestSchema),
  lines: z.array(lineSchema),
}
const orderSchema = z.object({
  reference: z.string(),
  locationId: z.string(),
  placedBy: z.object({ name: z.string(), email: z.string(), phone: z.string().optional() }),
  sentAt: z.string(),
  status: z.enum(orderStatuses),
  /** Orders saved before chefs could change them have none. */
  revision: z.number().default(1),
  chefChange: z.object({ at: z.string(), by: z.string(), before: z.object(contents) }).optional(),
  cancelRequest: z.object({ at: z.string(), by: z.string(), keptAt: z.string().optional() }).optional(),
  cancelReason: z.string().optional(),
  correcting: z.object({ invoiceId: z.string(), number: z.string(), method: z.enum(['void_and_replace', 'revise']), reason: z.string() }).optional(),
  invoiceVoided: z.boolean().optional(),
  confirmedAt: z.string().optional(),
  deliveredAt: z.string().optional(),
  ...contents,
})

/**
 * What this device has added to one data set: new orders, their submit keys,
 * confirmations and when they were made, orders the office changed (kept whole, by reference), the prices
 * the office saved, by client and product, and its delivery times.
 */
const changesSchema = z.object({
  added: z.array(orderSchema),
  submitKeys: z.record(z.string(), z.string()),
  confirmed: z.array(z.string()),
  confirmedAt: z.record(z.string(), z.string()).default({}),
  revised: z.record(z.string(), orderSchema).default({}),
  prices: z.record(z.string(), z.record(z.string(), z.number())).default({}),
  deliveryTimes: deliveryTimesSchema.optional(),
})
type Changes = z.infer<typeof changesSchema>
const storedSchema = z.record(z.string(), changesSchema)

function noChanges(): Changes {
  return { added: [], submitKeys: {}, confirmed: [], confirmedAt: {}, revised: {}, prices: {} }
}

export interface OrderBook {
  readonly dataset: Dataset
  /** Every order, newest first. */
  allOrders(): PastOrder[]
  /** One location's orders, newest first. */
  ordersFor(locationId: string): PastOrder[]
  findBySubmitKey(submitKey: string): PastOrder | undefined
  nextReference(): string
  add(order: PastOrder, submitKey: string): void
  /** Confirms an order; doing it again changes nothing. */
  confirm(reference: string): { order: PastOrder; changed: boolean }
  /** Takes a confirmation back; doing it again changes nothing. */
  undoConfirm(reference: string): { order: PastOrder; changed: boolean }
  /** Replaces an order with its changed version: the office's, or the chef's with the submit key it was sent with. */
  revise(order: PastOrder, submitKey?: string): void
  /** Saves a client's price for a product, used by that client's catalog and later orders. */
  savePrice(clientName: string, productId: string, unitPrice: Cents): void
  /** The catalog with a client's saved prices filled in. */
  catalogFor(clientName: string): Catalog
  /** The times the office lets a chef ask for. */
  deliveryTimes(): DeliveryTimeSetting
  saveDeliveryTimes(setting: DeliveryTimeSetting): void
}

export function createOrderBook(
  datasetId: DatasetId,
  today: IsoDate,
  storage: Storage | undefined = globalThis.localStorage,
): OrderBook {
  const dataset = buildDataset(datasetId, today)
  const invented = Object.values(dataset.history).flat()

  function readAll(): Record<string, Changes> {
    try {
      const text = storage?.getItem(storageKey)
      const parsed = text ? storedSchema.safeParse(JSON.parse(text)) : undefined
      return parsed?.success ? parsed.data : {}
    } catch {
      return {}
    }
  }

  function changes(): Changes {
    return readAll()[datasetId] ?? noChanges()
  }

  function save(next: Changes) {
    try {
      storage?.setItem(storageKey, JSON.stringify({ ...readAll(), [datasetId]: next }))
    } catch {
      // A device that refuses storage keeps nothing; the prototype still works for this visit.
    }
  }

  function allOrders(): PastOrder[] {
    const { added, confirmed, confirmedAt, revised } = changes()
    return [...added, ...invented]
      .map((order) => revised[order.reference] ?? order)
      .map((order) => (confirmed.includes(order.reference) ? { ...order, status: 'confirmed' as const, confirmedAt: confirmedAt[order.reference] } : order))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
      .map((order) => structuredClone(order))
  }

  return {
    dataset,
    allOrders,
    ordersFor: (locationId) => allOrders().filter((order) => order.locationId === locationId),
    findBySubmitKey(submitKey) {
      const reference = changes().submitKeys[submitKey]
      return reference ? allOrders().find((order) => order.reference === reference) : undefined
    },
    nextReference() {
      const highest = Math.max(0, ...allOrders().map((order) => Number(order.reference)).filter(Number.isFinite))
      return String(highest + 1)
    },
    add(order, submitKey) {
      const current = changes()
      save({
        ...current,
        added: [...current.added, JSON.parse(JSON.stringify(order))],
        submitKeys: { ...current.submitKeys, [submitKey]: order.reference },
      })
    },
    confirm(reference) {
      const order = allOrders().find((item) => item.reference === reference)
      if (!order) throw new Error(`No order ${reference} in the prototype.`)
      const result = confirmOrder(order.status)
      if (result.changed) {
        const current = changes()
        const at = new Date().toISOString()
        save({ ...current, confirmed: [...current.confirmed, reference], confirmedAt: { ...current.confirmedAt, [reference]: at } })
        return { order: { ...order, status: result.status, confirmedAt: at }, changed: true }
      }
      return { order, changed: false }
    },
    undoConfirm(reference) {
      const find = () => allOrders().find((item) => item.reference === reference)
      const order = find()
      if (!order) throw new Error(`No order ${reference} in the prototype.`)
      const result = undoConfirm(order, new Date().toISOString())
      if (result.changed) {
        const current = changes()
        save({ ...current, confirmed: current.confirmed.filter((item) => item !== reference) })
        // Changed by the office after confirming: store it as sent.
        const after = find()
        if (after?.status === 'confirmed') {
          const latest = changes()
          save({ ...latest, revised: { ...latest.revised, [reference]: { ...after, status: 'sent', confirmedAt: undefined } } })
        }
      }
      return { order: { ...order, status: result.status, confirmedAt: undefined }, changed: result.changed }
    },
    revise(order, submitKey) {
      const current = changes()
      save({
        ...current,
        revised: { ...current.revised, [order.reference]: JSON.parse(JSON.stringify(order)) },
        submitKeys: submitKey ? { ...current.submitKeys, [submitKey]: order.reference } : current.submitKeys,
      })
    },
    savePrice(clientName, productId, unitPrice) {
      const current = changes()
      const client = { ...current.prices[clientName], [productId]: unitPrice }
      save({ ...current, prices: { ...current.prices, [clientName]: client } })
    },
    deliveryTimes: () => changes().deliveryTimes ?? dataset.deliveryTimes,
    saveDeliveryTimes(setting) {
      save({ ...changes(), deliveryTimes: setting })
    },
    catalogFor(clientName) {
      const saved = changes().prices[clientName] ?? {}
      return {
        categories: dataset.catalog.categories,
        products: dataset.catalog.products.map((product) =>
          product.unitPrice === null && saved[product.id] !== undefined ? { ...product, unitPrice: saved[product.id] ?? null } : product,
        ),
      }
    },
  }
}
