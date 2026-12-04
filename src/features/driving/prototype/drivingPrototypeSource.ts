import { invoiceReady, waitsForPrice } from '@core/invoicing'
import { RefusedError } from '@core/orderInput'
import type { IsoDate } from '@core/ordering'

import { pause, PrototypeNetworkError, prototypeBrand, todayInMiami } from '@/prototype/common'
import { buildDataset, type DatasetId } from '@/prototype/fixtures'
import { createOrderBook } from '@/prototype/orderBook'
import type { DriveLine, DriveOrder } from '../model'
import type { DrivingSource } from '../data/source'

const prototypeDriver = { name: 'Marco Díaz', email: 'marco@mercado.example.com' }

/** Invented addresses, so the map button has somewhere to go. */
const streets = ['1450 NW 14th St', '3100 SW 62nd Ave', '8900 N Kendall Dr', '201 NE 2nd Ave', '16201 SW 95th Ave']

/**
 * The driver's screens on the invented data the chef's and the office's prototypes share: an
 * order the office confirms there shows here. What is loaded is kept for this tab only.
 * Local and staging builds only.
 */
export function createDrivingPrototypeSource(datasetId: DatasetId, options: { isOffline: () => boolean }): DrivingSource {
  const today = todayInMiami()
  const book = createOrderBook(datasetId, today)
  const { officeLocations, catalog } = buildDataset(datasetId, today)
  const categories = new Map(catalog.categories.map((category, position) => [category.id, { ...category, position }]))
  const categoryOf = new Map(catalog.products.map((product) => [product.id, categories.get(product.categoryId)]))
  const loads = new Map<string, number>()
  const stopOrders = new Map<IsoDate, string[]>()

  const live = () => book.allOrders().filter((order) => order.status === 'sent' || order.status === 'confirmed' || order.status === 'delivered')

  function orderFrom(order: ReturnType<typeof book.allOrders>[number]): DriveOrder {
    const place = officeLocations.find((location) => location.id === order.locationId)
    const withLoad = (line: Omit<DriveLine, 'loaded'>): DriveLine => {
      const loaded = loads.get(line.id)
      return loaded === undefined ? line : { ...line, loaded }
    }
    const index = Math.max(0, officeLocations.findIndex((location) => location.id === order.locationId))
    return {
      reference: order.reference,
      placedBy: order.placedBy.name,
      ...(order.placedBy.phone ? { placedByPhone: order.placedBy.phone } : {}),
      location: {
        id: order.locationId,
        name: place?.name ?? order.locationId,
        clientName: place?.clientName ?? '',
        address: [streets[index % streets.length] ?? '', 'Miami, FL'],
        contacts: place?.phone ? [{ name: place.name, role: 'receives', phone: place.phone }] : [],
      },
      ...(order.deliveryTime ? { deliveryTime: order.deliveryTime } : {}),
      sentAt: order.sentAt,
      status: order.status as DriveOrder['status'],
      invoiced: order.status !== 'sent' && invoiceReady(order, new Date().toISOString()),
      needsPrice: waitsForPrice(order),
      revision: order.revision,
      ...(order.deliveredAt ? { deliveredAt: order.deliveredAt } : {}),
      lines: [
        ...order.lines.map((line) => {
          const category = categoryOf.get(line.productId)
          return withLoad({ id: `${order.reference}:${line.productId}`, productId: line.productId, name: line.name, unit: line.unit, ...(category ? { category } : {}), quantity: line.quantity })
        }),
        ...order.requests.map((request) => withLoad({ id: `${order.reference}:${request.id}`, name: { en: request.text, es: request.text }, quantity: request.quantity })),
      ],
    }
  }

  async function reached() {
    await pause()
    if (options.isOffline()) throw new PrototypeNetworkError()
  }

  return {
    key: `prototype:${datasetId}`,
    async getSession() {
      await reached()
      return { person: prototypeDriver, brand: prototypeBrand(), office: true, mayInvoice: true }
    },
    async getDays() {
      await reached()
      const later = [...new Set(live().filter((order) => order.status !== 'delivered' && order.deliveryDate > today).map((order) => order.deliveryDate))].sort().slice(0, 2)
      return { today, days: [today, ...later] }
    },
    async getOrders(day: IsoDate) {
      await reached()
      return live()
        .filter((order) => order.deliveryDate === day)
        .map(orderFrom)
    },
    async setLoaded(items, loaded) {
      await reached()
      for (const line of live().map(orderFrom).flatMap((order) => (order.status === 'delivered' ? [] : order.lines))) {
        if (!items.includes(line.id)) continue
        if (loaded && line.quantity > 0) loads.set(line.id, line.quantity)
        else if (!loaded) loads.delete(line.id)
      }
    },
    async getStopOrder(day) {
      await reached()
      return stopOrders.get(day) ?? []
    },
    async setStopOrder(day, locations) {
      await reached()
      stopOrders.set(day, [...new Set(locations)])
    },
    productPhotos: async () => Object.fromEntries(catalog.products.flatMap((product) => (product.photo ? [[product.id, product.photo]] : []))),
    async invoiceOrder(reference, revision) {
      await reached()
      const order = live().find((item) => item.reference === reference)
      if (!order) throw new RefusedError('not_allowed')
      if (order.status === 'sent' && (order.revision !== revision || waitsForPrice(order))) throw new RefusedError(order.revision !== revision ? 'stale' : 'not_invoiceable')
      book.confirm(reference)
    },
  }
}
