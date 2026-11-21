import { pause, PrototypeNetworkError, prototypeBrand, todayInMiami } from '@/prototype/common'
import type { DatasetId } from '@/prototype/fixtures'
import { createOrderBook } from '@/prototype/orderBook'
import type { PastOrder } from '@/features/ordering/model'
import type { OfficeSource } from '../data/source'
import type { OfficeOrder } from '../model'

export interface OfficePrototypeOptions {
  /** Read on every call, so the connection can be switched off while a screen is open. */
  isOffline: () => boolean
}

/**
 * The office's screens on invented data, through the order book the ordering
 * prototype shares: an order a chef sends appears here, and a confirmation made
 * here shows in the chef's history. Local and staging builds only.
 */
export function createOfficePrototypeSource(
  datasetId: DatasetId,
  options: OfficePrototypeOptions,
  storage?: Pick<Storage, 'getItem' | 'setItem'>,
): OfficeSource {
  const today = todayInMiami()
  const book = createOrderBook(datasetId, today, storage ?? globalThis.localStorage)
  const locations = new Map(book.dataset.officeLocations.map((location) => [location.id, location]))

  function withLocation(order: PastOrder): OfficeOrder {
    const location = locations.get(order.locationId)
    if (!location) throw new Error(`Prototype order ${order.reference} names an unknown location.`)
    return { ...order, location }
  }

  async function call<T>(work: () => T, ms?: number): Promise<T> {
    await pause(ms)
    if (options.isOffline()) throw new PrototypeNetworkError()
    return structuredClone(work())
  }

  return {
    key: `office-prototype-${datasetId}`,
    getSession: () => call(() => ({ brand: prototypeBrand, today })),
    listOrders: () => call(() => book.allOrders().map(withLocation)),
    confirmOrder: (reference) => call(() => withLocation(book.confirm(reference).order), 500),
  }
}
