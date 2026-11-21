/**
 * The prototype's stand-in for the business's orders table, shared by the chef's
 * ordering screens and the office's inbox. It starts from the invented history in
 * `fixtures.ts` and keeps what is sent and confirmed on this device, so an order a
 * chef sends shows in the office inbox, and a confirmation shows in the chef's
 * history. Every call reads the device's copy afresh, so two screens never disagree.
 * Local and staging builds only; the real orders live in the database.
 */

import { confirmOrder } from '@core/orderStatus'
import type { IsoDate } from '@core/ordering'
import * as z from 'zod'

import type { PastOrder } from '@/features/ordering/model'
import { buildDataset, type Dataset, type DatasetId } from './fixtures'

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>

// v2: the demo data gained order 1050 on 2026-11-21, which orders saved under v1 could already hold.
const storageKey = 'order-portal.prototype-orders.v2'

const localized = z.object({ en: z.string(), es: z.string() })
const orderSchema = z.object({
  reference: z.string(),
  locationId: z.string(),
  sentAt: z.string(),
  deliveryDate: z.string(),
  status: z.enum(['sent', 'confirmed', 'delivered']),
  note: z.string(),
  requests: z.array(z.object({ id: z.string(), text: z.string(), quantity: z.number() })),
  lines: z.array(
    z.object({ productId: z.string(), name: localized, unit: localized, unitPrice: z.number().nullable(), quantity: z.number() }),
  ),
})

/** What this device has added to one data set: new orders, their submit keys, and confirmations. */
const changesSchema = z.object({
  added: z.array(orderSchema),
  submitKeys: z.record(z.string(), z.string()),
  confirmed: z.array(z.string()),
})
type Changes = z.infer<typeof changesSchema>
const storedSchema = z.record(z.string(), changesSchema)

function noChanges(): Changes {
  return { added: [], submitKeys: {}, confirmed: [] }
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
    const { added, confirmed } = changes()
    return [...added, ...invented]
      .map((order) => (confirmed.includes(order.reference) ? { ...order, status: 'confirmed' as const } : order))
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
        save({ ...current, confirmed: [...current.confirmed, reference] })
      }
      return { order: { ...order, status: result.status }, changed: result.changed }
    },
  }
}
