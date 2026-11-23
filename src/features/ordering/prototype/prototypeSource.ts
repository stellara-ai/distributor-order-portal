import { deliveryTimeFor, mayDeliverOn } from '@core/delivery'
import { usualFromHistory } from '@core/usual'

import { miamiDay, pause, PrototypeNetworkError, prototypeBrand, todayInMiami } from '@/prototype/common'
import type { DatasetId } from '@/prototype/fixtures'
import { createOrderBook } from '@/prototype/orderBook'
import type { OrderingSource } from '../data/source'
import type { OrderSubmission, PastOrder } from '../model'

export interface PrototypeOptions {
  /** The first attempt to send records the order and then reports a failure, as a lost reply would. */
  failFirstSend: boolean
  /** Read on every call, so the connection can be switched off while a screen is open. */
  isOffline: () => boolean
}

/** The chef's screens on invented data, through the order book the office prototype shares. */
export function createPrototypeSource(datasetId: DatasetId, options: PrototypeOptions): OrderingSource {
  const today = todayInMiami()
  const book = createOrderBook(datasetId, today)
  const { dataset } = book
  // A location's catalog carries its client's prices; the prototype names clients by name.
  function clientOf(locationId: string): string {
    const location = dataset.locations.find((item) => item.id === locationId)
    if (!location) throw new Error(`Unknown location ${locationId}`)
    return location.clientName
  }
  const failedOnce = new Set<string>()

  async function call<T>(read: () => T): Promise<T> {
    await pause()
    if (options.isOffline()) throw new PrototypeNetworkError()
    return structuredClone(read())
  }

  return {
    key: `prototype-${datasetId}-${options.failFirstSend ? 'fail' : 'ok'}`,
    getSession: () =>
      call(() => ({ brand: prototypeBrand, locations: dataset.locations, deliveryWeekdays: dataset.deliveryWeekdays, deliveryTimes: book.deliveryTimes(), today })),
    getCatalog: (locationId) => call(() => book.catalogFor(clientOf(locationId))),
    // Built from the location's history the way the server will: the last four weeks.
    getUsual: (locationId) =>
      call(() =>
        usualFromHistory(
          book.ordersFor(locationId).map((order) => ({ orderedOn: miamiDay(order.sentAt), lines: order.lines })),
          today,
        ),
      ),
    getHistory: (locationId) => call(() => book.ordersFor(locationId)),
    findSubmitted: (submitKey) => call(() => book.findBySubmitKey(submitKey) ?? null),

    async submitOrder(sent: OrderSubmission) {
      // What a real request does: the server gets a copy, never the screen's own objects.
      const submission: OrderSubmission = JSON.parse(JSON.stringify(sent))
      await pause(700)
      if (options.isOffline()) throw new PrototypeNetworkError()

      // The same submit key always returns the order it first made.
      let order = book.findBySubmitKey(submission.submitKey)
      if (!order) {
        // What the use case will do: the screen's day and time are checked against the business's own settings.
        if (!mayDeliverOn(submission.deliveryDate, todayInMiami(), dataset.deliveryWeekdays)) {
          throw new Error(`The business does not deliver on ${submission.deliveryDate}.`)
        }
        const deliveryTime = submission.deliveryTime ? deliveryTimeFor(submission.deliveryTime, book.deliveryTimes()) : undefined
        if (submission.deliveryTime && !deliveryTime) throw new Error('The office does not offer that delivery time.')
        order = {
          reference: book.nextReference(),
          locationId: submission.locationId,
          // Who sent it comes from the session on the server, never from the screen.
          placedBy: book.dataset.chef,
          sentAt: new Date().toISOString(),
          deliveryDate: submission.deliveryDate,
          ...(deliveryTime ? { deliveryTime } : {}),
          status: 'sent',
          note: submission.note,
          requests: submission.requests,
          lines: submission.lines.map(({ productId, quantity }) => {
            const product = book.catalogFor(clientOf(submission.locationId)).products.find((item) => item.id === productId)
            if (!product) throw new Error(`Unknown product ${productId}`)
            // The price is the business's, read here, never one sent by the screen.
            return { productId, name: product.name, unit: product.unit, unitPrice: product.unitPrice, quantity }
          }),
        } satisfies PastOrder
        book.add(order, submission.submitKey)
      }

      if (options.failFirstSend && !failedOnce.has(submission.submitKey)) {
        failedOnce.add(submission.submitKey)
        throw new PrototypeNetworkError()
      }
      return structuredClone(order)
    },
  }
}
