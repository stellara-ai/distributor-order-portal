import { assertSeen } from '@core/chefChanges'
import { rangesToFix } from '@core/delivery'
import { editLine } from '@core/orderChanges'

import { pause, PrototypeNetworkError, prototypeBrand, todayInMiami } from '@/prototype/common'
import type { DatasetId } from '@/prototype/fixtures'
import { createOrderBook } from '@/prototype/orderBook'
import type { PastOrder } from '@/shared/orderTypes'
import type { OfficeLineEdit, OfficeSource } from '../data/source'
import type { OfficeOrder } from '../model'

export interface OfficePrototypeOptions {
  /** Read on every call, so the connection can be switched off while a screen is open. */
  isOffline: () => boolean
  /** After the office confirms, changes or sets anything, so the chef's screens in this tab read it again. */
  onSaved?: () => void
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

  // What the use case will do: confirm only what the office has seen. Confirming again is harmless.
  function confirm(reference: string, revision: number): OfficeOrder {
    const current = book.allOrders().find((item) => item.reference === reference)
    if (current?.status === 'sent') assertSeen(current, revision)
    const { order } = book.confirm(reference)
    options.onSaved?.()
    return withLocation(order)
  }

  // What the use case will do: apply the shared rule to the stored order, never to the screen's copy.
  function changeLine(reference: string, revision: number, edit: OfficeLineEdit): OfficeOrder {
    const order = book.allOrders().find((item) => item.reference === reference)
    if (!order) throw new Error(`No order ${reference} in the prototype.`)
    assertSeen(order, revision)
    const at = new Date().toISOString()
    const { target, savePriceForClient, ...change } = edit
    let revised: PastOrder
    if (target.kind === 'product') {
      const line = order.lines.find((item) => item.productId === target.productId)
      if (!line) throw new Error(`Order ${reference} has no product ${target.productId}.`)
      revised = {
        ...order,
        lines: order.lines.map((item) => (item === line ? editLine(order.status, item, change, at) : item)),
      }
      if (savePriceForClient && change.unitPrice !== undefined) {
        book.savePrice(withLocation(order).location.clientName, target.productId, change.unitPrice)
      }
    } else {
      const request = order.requests.find((item) => item.id === target.requestId)
      if (!request) throw new Error(`Order ${reference} has no request ${target.requestId}.`)
      revised = {
        ...order,
        requests: order.requests.map((item) => (item === request ? editLine(order.status, item, change, at) : item)),
      }
    }
    revised.revision = order.revision + 1
    book.revise(revised)
    options.onSaved?.()
    return withLocation(revised)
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
    confirmOrder: (reference, revision) => call(() => confirm(reference, revision), 500),
    undoConfirm: (reference) =>
      call(() => {
        const { order } = book.undoConfirm(reference)
        options.onSaved?.()
        return withLocation(order)
      }, 400),
    editLine: (reference, revision, edit) => call(() => changeLine(reference, revision, edit), 400),
    getDeliveryTimes: () => call(() => book.deliveryTimes()),
    saveDeliveryTimes: (setting) =>
      call(() => {
        // What the use case will do: the same rule as the screen, on the server's side.
        if (rangesToFix(setting).length > 0) throw new Error('A delivery time ends before it starts.')
        book.saveDeliveryTimes(JSON.parse(JSON.stringify(setting)))
        options.onSaved?.()
        return book.deliveryTimes()
      }, 400),
  }
}
