/**
 * What a chef does to an order: send it, change it, ask to cancel it. Each checks what the
 * screen sent, reads what the rules need, applies them, and saves in one step. The person
 * is the one the server signed in, and every price is the business's.
 */

import { askToCancel as ask, withdrawCancel } from '../core/cancelRequest.ts'
import { applyChefChange, ChefChangeError, StaleOrderError } from '../core/chefChanges.ts'
import { type DeliveryTime, type DeliveryTimeSetting, deliveryTimeFor, mayDeliverOn } from '../core/delivery.ts'
import type { OfficeRequest, OrderPerson, PastOrder, PastOrderLine } from '../core/order.ts'
import type { Thousandths } from '../core/money.ts'
import { cancelInput, changeInput, RefusedError, submissionInput } from '../core/orderInput.ts'
import type { IsoDate, Weekday } from '../core/ordering.ts'
import { OrderStatusError } from '../core/orderStatus.ts'

/** A location the person may order for, with what its business decides. */
export interface ChefPlace {
  person: OrderPerson
  /** Today in the business's time zone. */
  today: IsoDate
  deliveryWeekdays: Weekday[]
  deliveryTimes: DeliveryTimeSetting
}

export type PricedProduct = Pick<PastOrderLine, 'productId' | 'name' | 'unit' | 'unitPrice'>
export type ChefAction = 'submit_order' | 'change_order' | 'ask_to_cancel' | 'withdraw_cancel'

export interface ChefSave {
  action: ChefAction
  locationId: string
  submitKey?: string
  /** The revision the change was made from. */
  seen?: number
  /** A new order sent from this favorite. */
  favoriteId?: string
  order: Omit<PastOrder, 'reference' | 'placedBy' | 'sentAt' | 'status' | 'locationId'> & { reference?: string }
}

/** The database as these use cases need it. It answers only for the person it was made for. */
export interface ChefOrderStore {
  /** Undefined when the person may not order for the location. */
  place(locationId: string): Promise<ChefPlace | undefined>
  /** The business's active products among these, at the location's prices. */
  products(locationId: string, ids: string[]): Promise<PricedProduct[]>
  order(locationId: string, reference: string): Promise<PastOrder | undefined>
  submitted(locationId: string, submitKey: string): Promise<PastOrder | undefined>
  /** Everything or nothing. Gives the order's number. */
  save(save: ChefSave): Promise<string>
}

export function parsed<T>(schema: { safeParse(input: unknown): { success: true; data: T } | { success: false } }, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success) throw new RefusedError('invalid')
  return result.data
}

async function placeFor(store: ChefOrderStore, locationId: string): Promise<ChefPlace> {
  const place = await store.place(locationId)
  if (!place) throw new RefusedError('not_allowed')
  return place
}

/** The day and the time against the business's own settings. An order being changed may keep the ones it has. */
function checkedTime(wanted: Pick<ReturnType<typeof submissionInput.parse>, 'deliveryDate' | 'deliveryTime'>, place: ChefPlace, current?: PastOrder): DeliveryTime | undefined {
  if (wanted.deliveryDate !== current?.deliveryDate && !mayDeliverOn(wanted.deliveryDate, place.today, place.deliveryWeekdays)) {
    throw new RefusedError('invalid', 'The business does not deliver that day.')
  }
  if (!wanted.deliveryTime) return undefined
  const time = deliveryTimeFor(wanted.deliveryTime, place.deliveryTimes, current?.deliveryTime)
  if (!time) throw new RefusedError('invalid', 'The office does not offer that time.')
  return time
}

async function pricedLines(store: ChefOrderStore, locationId: string, ids: string[]) {
  const products = new Map((await store.products(locationId, ids)).map((product) => [product.productId, product]))
  return (productId: string, quantity: Thousandths): PastOrderLine | undefined => {
    const product = products.get(productId)
    return product && { productId, name: product.name, unit: product.unit, unitPrice: product.unitPrice, quantity }
  }
}

async function savedOrder(store: ChefOrderStore, locationId: string, reference: string): Promise<PastOrder> {
  const order = await store.order(locationId, reference)
  if (!order) throw new Error(`Order ${reference} cannot be read after it was saved.`)
  return order
}

/** Sending the same key again gives the order it first made. */
export async function submitOrder(store: ChefOrderStore, input: unknown): Promise<PastOrder> {
  const wanted = parsed(submissionInput, input)
  const { locationId, submitKey } = wanted
  const place = await placeFor(store, locationId)
  const already = await store.submitted(locationId, submitKey)
  if (already) return already
  if (wanted.lines.length + wanted.requests.length === 0) throw new RefusedError('invalid', 'An order needs at least one product or request.')
  const deliveryTime = checkedTime(wanted, place)
  const lineFor = await pricedLines(store, locationId, wanted.lines.map((line) => line.productId))
  const lines = wanted.lines.map(({ productId, quantity }) => {
    const line = lineFor(productId, quantity)
    if (!line) throw new RefusedError('invalid', 'The business does not list that product.')
    return line
  })
  const reference = await store.save({
    action: 'submit_order',
    locationId,
    submitKey,
    ...(wanted.favoriteId ? { favoriteId: wanted.favoriteId } : {}),
    order: {
      deliveryDate: wanted.deliveryDate,
      ...(deliveryTime ? { deliveryTime } : {}),
      revision: 1,
      note: wanted.note,
      lines,
      requests: wanted.requests,
    },
  })
  return savedOrder(store, locationId, reference)
}

/** The rules' own errors, as the screen receives them. */
function refusing<T>(work: () => T): T {
  try {
    return work()
  } catch (error) {
    if (error instanceof StaleOrderError) throw new RefusedError('stale')
    if (error instanceof OrderStatusError) throw new RefusedError('closed')
    if (error instanceof ChefChangeError) throw new RefusedError('invalid', error.message)
    throw error
  }
}

/** Until the office invoices it. The same key again gives the order as it is. */
export async function changeOrder(store: ChefOrderStore, input: unknown, now: string): Promise<PastOrder> {
  const wanted = parsed(changeInput, input)
  const { locationId, submitKey, reference } = wanted
  const place = await placeFor(store, locationId)
  const already = await store.submitted(locationId, submitKey)
  if (already) return already
  const current = await store.order(locationId, reference)
  if (!current) throw new RefusedError('not_allowed')
  const deliveryTime = checkedTime(wanted, place, current)
  const newLine = await pricedLines(store, locationId, wanted.lines.map((line) => line.productId))
  const order = refusing(() =>
    applyChefChange<PastOrderLine, OfficeRequest, PastOrder>(
      current,
      {
        revision: wanted.revision,
        deliveryDate: wanted.deliveryDate,
        ...(deliveryTime ? { deliveryTime } : {}),
        note: wanted.note,
        lines: wanted.lines,
        requests: wanted.requests,
      },
      {
        newLine,
        // Only what the chef wrote: a price for it is the office's to set.
        newRequest: ({ id, text, quantity }) => ({ id, text, quantity }),
        at: now,
        by: place.person.name,
      },
    ),
  )
  await store.save({ action: 'change_order', locationId, submitKey, seen: wanted.revision, order })
  return savedOrder(store, locationId, reference)
}

/** Asks the office to cancel, or takes that back. Safe to repeat. */
export async function askToCancel(store: ChefOrderStore, input: unknown, now: string): Promise<PastOrder> {
  const { locationId, reference, cancel } = parsed(cancelInput, input)
  const place = await placeFor(store, locationId)
  const current = await store.order(locationId, reference)
  if (!current) throw new RefusedError('not_allowed')
  const order = refusing(() => (cancel ? ask(current, { at: now, by: place.person.name }) : withdrawCancel(current)))
  if (order === current) return current
  await store.save({ action: cancel ? 'ask_to_cancel' : 'withdraw_cancel', locationId, seen: current.revision, order })
  return savedOrder(store, locationId, reference)
}
