import { askToCancel, withdrawCancel } from '@core/cancelRequest'
import { applyChefChange, asked } from '@core/chefChanges'
import { type DeliveryTime, deliveryTimeFor, mayDeliverOn } from '@core/delivery'
import { usualFromHistory } from '@core/usual'
import type { LocationMoney } from '@core/payments'
import { invoiceCsv, orderCsv } from '@core/invoiceExport'
import { summarizeSentOrder } from '@core/ordering'
import { saveCsv } from '@/shared/saveFile'
import { type ProductLook, productLooks } from '@core/customerFeatures'
import * as z from 'zod'

import { readStored, writeStored } from '@/shared/deviceStorage'

import { createPrototypeFavorites } from './prototypeFavorites'

import { miamiDay, pause, PrototypeNetworkError, prototypeBrand, todayInMiami } from '@/prototype/common'
import { featuresInForce } from '@core/customerFeatures'
import type { DatasetId } from '@/prototype/fixtures'
import { createOrderBook } from '@/prototype/orderBook'
import type { OrderingSource } from '../data/source'
import type { CancelAsk, OrderChange, OrderSubmission, PastOrder, PastOrderLine } from '../model'

export interface PrototypeOptions {
  /** The first attempt to send records the order and then reports a failure, as a lost reply would. */
  failFirstSend: boolean
  /** Read on every call, so the connection can be switched off while a screen is open. */
  isOffline: () => boolean
  /** After the chef sends or changes an order, so the office's screens in this tab read it. */
  onSaved?: () => void
  /** A location's money, from the office's ledger in this tab; none when not given. */
  locationMoney?: (locationId: string) => LocationMoney | null
}

/** The chef's screens on invented data, through the order book the office prototype shares. */
/** The demo business lets favorites send on their own (off by default), so the demo shows it. */
const demoFeatures = featuresInForce({ autoSend: true })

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

  /** The price is the business's, read here, never one sent by the screen. */
  function newLine(locationId: string, productId: string, quantity: number): PastOrderLine | undefined {
    const product = book.catalogFor(clientOf(locationId)).products.find((item) => item.id === productId)
    return product && { productId, name: product.name, unit: product.unit, unitPrice: product.unitPrice, quantity }
  }

  // What the use case will do: the screen's day and time are checked against the business's
  // own settings. An order being changed may keep the day and the time it has.
  function checkedTime(sent: OrderSubmission, current?: PastOrder): DeliveryTime | undefined {
    if (sent.deliveryDate !== current?.deliveryDate && !mayDeliverOn(sent.deliveryDate, todayInMiami(), dataset.deliveryWeekdays)) {
      throw new Error(`The business does not deliver on ${sent.deliveryDate}.`)
    }
    const time = sent.deliveryTime ? deliveryTimeFor(sent.deliveryTime, book.deliveryTimes(), current?.deliveryTime) : undefined
    if (sent.deliveryTime && !time) throw new Error('The office does not offer that delivery time.')
    return time
  }

  function loseFirstAnswer(submitKey: string) {
    if (options.failFirstSend && !failedOnce.has(submitKey)) {
      failedOnce.add(submitKey)
      throw new PrototypeNetworkError()
    }
  }

  async function call<T>(read: () => T): Promise<T> {
    await pause()
    if (options.isOffline()) throw new PrototypeNetworkError()
    return structuredClone(read())
  }

  /** The person's list or pictures, as the server would keep it: in this browser, so a reload keeps it. */
  const lookKey = 'order-portal.demo.product-look'
  let productLook: ProductLook = readStored(lookKey, z.enum(productLooks)) ?? 'list'
  return {
    key: `prototype-${datasetId}-${options.failFirstSend ? 'fail' : 'ok'}`,
    getSession: () =>
      call(() => ({ brand: prototypeBrand(), person: dataset.chef, locations: dataset.locations, deliveryWeekdays: dataset.deliveryWeekdays, deliveryTimes: book.deliveryTimes(), today, cutoff: '18:00', features: demoFeatures, productLook })),
    setProductLook: (look) =>
      call(() => {
        productLook = look
        writeStored(lookKey, look)
      }),
    getCatalog: (locationId) => call(() => book.catalogFor(clientOf(locationId))),
    // Built from the location's history the way the server does: what it orders often.
    getUsual: (locationId) =>
      call(() =>
        usualFromHistory(
          // What the chef asked for, never what the office made of it.
          book
            .ordersFor(locationId)
            .filter((order) => order.status !== 'canceled')
            .map((order) => ({
              orderedOn: miamiDay(order.sentAt),
              lines: order.lines.map((line) => ({ productId: line.productId, quantity: asked(line) })),
            })),
          today,
        ),
      ),
    ...createPrototypeFavorites(call, (locationId) => {
      const [latest] = book.ordersFor(locationId).filter((order) => order.status !== 'canceled').sort((a, b) => b.sentAt.localeCompare(a.sentAt))
      return latest ? latest.lines.map((line) => ({ productId: line.productId, quantity: asked(line) })).filter((line) => line.quantity > 0) : []
    }),
    signatureLink: async (path) => path,
    orderHistory: async () => null,
    invoiceLink: async (path) => path,
    locationMoney: (locationId) => call(() => options.locationMoney?.(locationId) ?? null),
    // The demo saves spreadsheets of the orders shown and of the invented invoices of those invoiced; it keeps no PDFs.
    exportForCustomer: ({ kind, orders, location, name, words }) =>
      call(() => {
        if (kind === 'pdfs') return 0
        const shown = orders.slice(0, 500)
        if (kind === 'orders') {
          const rows = shown.map((order) => {
            const summary = summarizeSentOrder(order)
            return { reference: order.reference, sentDay: order.sentAt.slice(0, 10), deliveryDate: order.deliveryDate, client: location.clientName, location: location.name, status: order.status, products: summary.productCount, totalCents: summary.total, unpriced: summary.unpricedCount, sentBy: order.placedBy.name }
          })
          if (rows.length > 0) saveCsv(orderCsv(rows, words.orders), `${name('orders')}.csv`)
          return rows.length
        }
        const invoiced = shown.filter((order) => order.status === 'confirmed' || order.status === 'delivered')
        if (invoiced.length > 0)
          saveCsv(invoiceCsv(invoiced.map((order) => ({ number: order.reference, date: order.deliveryDate, deliveryDate: order.deliveryDate, client: location.clientName, location: location.name, reference: order.reference, totalCents: summarizeSentOrder(order).total, status: 'issued' as const })), words.invoices), `${name('invoices')}.csv`)
        return invoiced.length
      }),
    getHistory: (locationId) => call(() => book.ordersFor(locationId)),
    locationOfOrder: (reference) =>
      call(() => dataset.locations.find((location) => book.ordersFor(location.id).some((item) => item.reference === reference))?.id ?? null),
    askToCancel: ({ locationId, reference, cancel }: CancelAsk) =>
      call(() => {
        const current = book.ordersFor(locationId).find((item) => item.reference === reference)
        if (!current) throw new Error(`No order ${reference} for this location.`)
        const order = cancel ? askToCancel(current, { at: new Date().toISOString(), by: dataset.chef.name }) : withdrawCancel(current)
        book.revise(order)
        options.onSaved?.()
        return order
      }),
    findSubmitted: (submitKey) => call(() => book.findBySubmitKey(submitKey) ?? null),

    async submitOrder(sent: OrderSubmission) {
      // What a real request does: the server gets a copy, never the screen's own objects.
      const submission: OrderSubmission = JSON.parse(JSON.stringify(sent))
      await pause(700)
      if (options.isOffline()) throw new PrototypeNetworkError()

      // The same submit key always returns the order it first made.
      let order = book.findBySubmitKey(submission.submitKey)
      if (!order) {
        const deliveryTime = checkedTime(submission)
        order = {
          reference: book.nextReference(),
          locationId: submission.locationId,
          // Who sent it comes from the session on the server, never from the screen.
          placedBy: book.dataset.chef,
          sentAt: new Date().toISOString(),
          deliveryDate: submission.deliveryDate,
          ...(deliveryTime ? { deliveryTime } : {}),
          status: 'sent',
          revision: 1,
          note: submission.note,
          requests: submission.requests,
          lines: submission.lines.map(({ productId, quantity }) => {
            const line = newLine(submission.locationId, productId, quantity)
            if (!line) throw new Error(`Unknown product ${productId}`)
            return line
          }),
        } satisfies PastOrder
        book.add(order, submission.submitKey)
        options.onSaved?.()
      }
      loseFirstAnswer(submission.submitKey)
      return structuredClone(order)
    },

    async changeOrder(sent: OrderChange) {
      const change: OrderChange = JSON.parse(JSON.stringify(sent))
      await pause(700)
      if (options.isOffline()) throw new PrototypeNetworkError()

      let order = book.findBySubmitKey(change.submitKey)
      if (!order) {
        const current = book.ordersFor(change.locationId).find((item) => item.reference === change.reference)
        if (!current) throw new Error(`No order ${change.reference} for this location.`)
        const deliveryTime = checkedTime(change, current)
        order = applyChefChange<PastOrderLine, PastOrder['requests'][number], PastOrder>(
          current,
          { ...change, deliveryTime },
          {
            newLine: (productId, quantity) => newLine(change.locationId, productId, quantity),
            // Only what the chef wrote: a price for it is the office's to set.
            newRequest: ({ id, text, quantity }) => ({ id, text, quantity }),
            at: new Date().toISOString(),
            by: book.dataset.chef.name,
          },
        )
        book.revise(order, change.submitKey)
        options.onSaved?.()
      }
      loseFirstAnswer(change.submitKey)
      return structuredClone(order)
    },
  }
}
