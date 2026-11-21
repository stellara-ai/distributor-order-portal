import type { IsoDate } from '@core/ordering'
import { usualFromHistory } from '@core/usual'

import type { BusinessBrand } from '@/app/brand'

import type { OrderingSource } from '../data/source'
import type { OrderSubmission, PastOrder } from '../model'
import { buildDataset, type DatasetId } from './fixtures'

export interface PrototypeOptions {
  /** The first attempt to send records the order and then reports a failure, as a lost reply would. */
  failFirstSend: boolean
  /** Read on every call, so the connection can be switched off while a screen is open. */
  isOffline: () => boolean
}

export class PrototypeNetworkError extends Error {
  constructor() {
    super('The prototype is set to have no connection.')
    this.name = 'PrototypeNetworkError'
  }
}

/**
 * The prototype business's brand, from its brand board: Ivory top bar with the
 * light logo and Warm Brown text (Warm Brown bar with the dark logo in dark
 * appearance), Leaf Green for actions and entered quantities.
 * The logo files are kept on this computer only (git ignores the folder).
 */
const prototypeBrand: BusinessBrand = {
  primary: '#527A38',
  onPrimary: '#FFFFFF',
  bar: '#F1F0E5',
  onBar: '#521F12',
  barDark: '#521F12',
  onBarDark: '#F1F0E5',
  logo: {
    symbol: '/prototype-brand/logo-symbol.png',
    wordmark: '/prototype-brand/logo-wordmark.png',
    symbolDark: '/prototype-brand/logo-symbol-dark.png',
    wordmarkDark: '/prototype-brand/logo-wordmark-dark.png',
  },
}

/** A short pause, so loading states show as they will on a real connection. */
function pause(ms = 350): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** The calendar day a moment falls on in Miami, the prototype business's time zone. */
function miamiDay(moment: Date | string): IsoDate {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(moment))
}

function todayInMiami(): IsoDate {
  return miamiDay(new Date())
}

export function createPrototypeSource(datasetId: DatasetId, options: PrototypeOptions): OrderingSource {
  const today = todayInMiami()
  const data = buildDataset(datasetId, today)
  const sentByKey = new Map<string, PastOrder>()
  const failedOnce = new Set<string>()
  let nextReference = 2001

  async function call<T>(read: () => T): Promise<T> {
    await pause()
    if (options.isOffline()) throw new PrototypeNetworkError()
    return structuredClone(read())
  }

  return {
    key: `prototype-${datasetId}-${options.failFirstSend ? 'fail' : 'ok'}`,
    getSession: () =>
      call(() => ({ brand: prototypeBrand, locations: data.locations, deliveryWeekdays: data.deliveryWeekdays, today })),
    getCatalog: () => call(() => data.catalog),
    // Built from the location's history the way the server will: the last four weeks.
    getUsual: (locationId) =>
      call(() =>
        usualFromHistory(
          (data.history[locationId] ?? []).map((order) => ({
            orderedOn: miamiDay(order.sentAt),
            lines: order.lines,
          })),
          today,
        ),
      ),
    getHistory: (locationId) => call(() => data.history[locationId] ?? []),

    async submitOrder(sent: OrderSubmission) {
      // What a real request does: the server gets a copy, never the screen's own objects.
      const submission: OrderSubmission = JSON.parse(JSON.stringify(sent))
      await pause(700)
      if (options.isOffline()) throw new PrototypeNetworkError()

      // The same submit key always returns the order it first made.
      let order = sentByKey.get(submission.submitKey)
      if (!order) {
        order = {
          reference: String(nextReference++),
          locationId: submission.locationId,
          sentAt: new Date().toISOString(),
          deliveryDate: submission.deliveryDate,
          status: 'sent',
          note: submission.note,
          requests: submission.requests,
          lines: submission.lines.map(({ productId, quantity }) => {
            const product = data.catalog.products.find((item) => item.id === productId)
            if (!product) throw new Error(`Unknown product ${productId}`)
            // The price is the business's, read here, never one sent by the screen.
            return { productId, name: product.name, unit: product.unit, unitPrice: product.unitPrice, quantity }
          }),
        }
        sentByKey.set(submission.submitKey, order)
        data.history[submission.locationId] = [order, ...(data.history[submission.locationId] ?? [])]
      }

      if (options.failFirstSend && !failedOnce.has(submission.submitKey)) {
        failedOnce.add(submission.submitKey)
        throw new PrototypeNetworkError()
      }
      return structuredClone(order)
    },
  }
}
