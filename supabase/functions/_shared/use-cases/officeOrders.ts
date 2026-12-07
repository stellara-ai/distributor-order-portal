/**
 * What the office does to an order: changes its lines, moves its day, answers the kitchen's
 * cancel request or cancels it itself, invoices it and takes that back. Each checks what the screen sent, reads
 * the order as it is, applies the shared rules, and saves in one step. A price is the
 * business's, read here; the office may set only one that is missing.
 */

import { cancelReason, OtherNeedsWordsError, type OtherRules, ReasonNeededError } from '../core/actionReasons.ts'
import { cancelByBusiness, cancelOrder, keepOrder } from '../core/cancelRequest.ts'
import { assertSeen, StaleOrderError } from '../core/chefChanges.ts'
import { type DeliveryTimeSetting, rangesToFix } from '../core/delivery.ts'
import { DeliveryMoveError, moveDelivery as move } from '../core/deliveryMove.ts'
import { assertInvoiceable, NotInvoiceableError } from '../core/invoicing.ts'
import type { Cents } from '../core/money.ts'
import { addOfficeLine, type LineTarget } from '../core/officeLines.ts'
import type { CorrectionMethod, OfficeRequest, PastOrder, PastOrderLine } from '../core/order.ts'
import { editLine as edited, LineEditError } from '../core/orderChanges.ts'
import { addLineInput, answerCancelInput, cancelByBusinessInput, confirmInput, deliveryTimesInput, editLineInput, handleLookInput, moveDeliveryInput, RefusedError, undoInput } from '../core/orderInput.ts'
import type { IsoDate, Weekday } from '../core/ordering.ts'
import { OrderStatusError } from '../core/orderStatus.ts'
import { parsed, type PricedProduct } from './chefOrders.ts'

/** The business's document language: what Other alone is called on a voided invoice. */
export type DocumentLanguage = 'en' | 'es'

export type OfficeAction = 'edit_line' | 'add_line' | 'cancel_order' | 'keep_order' | 'move_delivery' | 'office_cancel'

export interface OfficeSave {
  action: OfficeAction
  /** As it was read: the save is refused when it has changed since. */
  seen: PastOrder
  order: PastOrder
  /** Kept as the client's for later orders, only where they have none. */
  price?: { productId: string; unitPrice: Cents }
}

/** The database as these use cases need it. It answers only for the person it was made for, and only to the office. */
export interface OfficeOrderStore {
  /** Throws a refusal when the person is in no office. */
  business(): Promise<{ today: IsoDate; deliveryWeekdays: Weekday[]; otherRules: OtherRules; language: DocumentLanguage }>
  order(reference: string): Promise<PastOrder | undefined>
  /** The business's product at the location's price; undefined when it is not listed. */
  product(locationId: string, productId: string): Promise<PricedProduct | undefined>
  save(save: OfficeSave): Promise<void>
  confirm(reference: string, revision: number): Promise<void>
  undo(reference: string, confirmedAt?: string): Promise<void>
  /** Sends the invoiced order back to be invoiced under the business's correction method, or the one given when it asks. */
  correct(reference: string, revision: number, reason: string, method?: CorrectionMethod, cancel?: boolean): Promise<void>
  saveDeliveryTimes(setting: DeliveryTimeSetting): Promise<void>
  /** Marks what the order needed looked at handled; again changes nothing. */
  handleLook(reference: string): Promise<void>
}

/** A line the office added and took back to zero leaves the order. */
const stillThere = (line: { quantity: number; added?: unknown }) => line.quantity > 0 || line.added === undefined

export async function found(store: OfficeOrderStore, reference: string): Promise<PastOrder> {
  await store.business()
  const order = await store.order(reference)
  if (!order) throw new RefusedError('not_allowed')
  return order
}

/** The rules' own errors, as the screen receives them. */
export function refusing<T>(work: () => T): T {
  try {
    return work()
  } catch (error) {
    if (error instanceof StaleOrderError) throw new RefusedError('stale')
    if (error instanceof OrderStatusError) throw new RefusedError('closed')
    if (error instanceof NotInvoiceableError) throw new RefusedError('not_invoiceable')
    if (error instanceof LineEditError || error instanceof DeliveryMoveError || error instanceof OtherNeedsWordsError || error instanceof ReasonNeededError) throw new RefusedError('invalid', error.message)
    throw error
  }
}

async function changed(store: OfficeOrderStore, reference: string, revision: number, action: OfficeAction, change: (order: PastOrder) => PastOrder, price?: OfficeSave['price']) {
  const seen = await found(store, reference)
  const order = refusing(() => {
    assertSeen(seen, revision)
    return change(seen)
  })
  if (order !== seen) await store.save({ action, seen, order, ...(price ? { price } : {}) })
  return { reference }
}

function changeLine<T extends PastOrderLine | OfficeRequest>(items: T[], isTarget: (item: T) => boolean, change: (item: T) => T): T[] {
  if (!items.some(isTarget)) throw new LineEditError('The line is not on the order.')
  return items.map((item) => (isTarget(item) ? change(item) : item)).filter(stillThere)
}

export async function editLine(store: OfficeOrderStore, input: unknown, now: string) {
  const { reference, revision, edit } = parsed(editLineInput, input)
  const { target, savePriceForClient, quantity, reason, unitPrice } = edit
  const change = { quantity, ...(reason ? { reason } : {}), ...(unitPrice === undefined ? {} : { unitPrice }) }
  const price = savePriceForClient && unitPrice !== undefined && target.kind === 'product' ? { productId: target.productId, unitPrice } : undefined
  return changed(
    store,
    reference,
    revision,
    'edit_line',
    (order) =>
      target.kind === 'product'
        ? { ...order, lines: changeLine(order.lines, (item) => item.productId === target.productId, (item) => edited(order, item, change, now)) }
        : { ...order, requests: changeLine(order.requests, (item) => item.id === target.requestId, (item) => edited(order, item, change, now)) },
    price,
  )
}

export async function addLine(store: OfficeOrderStore, input: unknown, now: string) {
  const { reference, revision, line: wanted } = parsed(addLineInput, input)
  const { product, quantity, unitPrice, savePriceForClient } = wanted
  const substitutes: LineTarget | undefined = wanted.substitutes
  let line: PastOrderLine | undefined
  let request: OfficeRequest | undefined
  if (product.kind === 'catalog') {
    const { locationId } = await found(store, reference)
    const listed = await store.product(locationId, product.productId)
    if (!listed) throw new RefusedError('invalid', 'The business does not list that product.')
    if (listed.unitPrice !== null && unitPrice !== undefined) throw new RefusedError('invalid', 'This product already has the business’s price.')
    line = { productId: listed.productId, name: listed.name, unit: listed.unit, unitPrice: listed.unitPrice ?? unitPrice ?? null, quantity }
  } else {
    request = { id: crypto.randomUUID(), text: product.name, quantity, ...(unitPrice === undefined ? {} : { unitPrice }) }
  }
  const price = product.kind === 'catalog' && savePriceForClient && unitPrice !== undefined ? { productId: product.productId, unitPrice } : undefined
  return changed(
    store,
    reference,
    revision,
    'add_line',
    (order) => addOfficeLine<PastOrderLine, OfficeRequest, PastOrder>(order, { line, request, quantity, substitutes }, now),
    price,
  )
}

export async function answerCancel(store: OfficeOrderStore, input: unknown, now: string) {
  const { reference, revision, cancel } = parsed(answerCancelInput, input)
  return changed(store, reference, revision, cancel ? 'cancel_order' : 'keep_order', (order) => (cancel ? cancelOrder(order) : keepOrder(order, now)))
}

/**
 * The business cancels a sent order itself, saying why; the customer and the drivers are told, the
 * reason included. Within the time to undo an invoice, undo it first; an invoiced order is voided.
 */
export async function cancelOrderByBusiness(store: OfficeOrderStore, input: unknown) {
  const { reference, revision, reason, other } = parsed(cancelByBusinessInput, input)
  const { otherRules } = await store.business()
  const kept = refusing(() => cancelReason({ ...(reason ? { reason } : {}), ...(other ? { other } : {}) }, otherRules))
  return changed(store, reference, revision, 'office_cancel', (order) => cancelByBusiness(order, kept))
}

export async function moveDelivery(store: OfficeOrderStore, input: unknown, now: string) {
  const { reference, revision, day } = parsed(moveDeliveryInput, input)
  const { today, deliveryWeekdays } = await store.business()
  return changed(store, reference, revision, 'move_delivery', (order) => move(order, day, { today, deliveryWeekdays, at: now }))
}

/** Starts the time to undo. Doing it again changes nothing. */
export async function confirmOrder(store: OfficeOrderStore, input: unknown) {
  const { reference, revision } = parsed(confirmInput, input)
  const order = await found(store, reference)
  if (order.status === 'sent') {
    refusing(() => {
      assertSeen(order, revision)
      assertInvoiceable(order)
    })
  }
  await store.confirm(reference, revision)
  return { reference }
}

/** Two minutes from invoicing, by the database's clock. Doing it again changes nothing. */
export async function undoConfirm(store: OfficeOrderStore, input: unknown) {
  const { reference, confirmedAt } = parsed(undoInput, input)
  await store.undo(reference, confirmedAt)
  return { reference }
}

/**
 * The office marks what an order signed with a reason that needs a look has had its look
 * (owner, 2026-12-06). Its lines and status stay; who did it and when are kept. Again, or with
 * nothing to look at, changes nothing.
 */
export async function handleLook(store: OfficeOrderStore, input: unknown) {
  const { reference } = parsed(handleLookInput, input)
  await found(store, reference)
  await store.handleLook(reference)
  return { reference }
}

export async function saveDeliveryTimes(store: OfficeOrderStore, input: unknown) {
  const setting = parsed(deliveryTimesInput, input)
  if (rangesToFix(setting).length > 0) throw new RefusedError('invalid', 'A delivery time ends before it starts.')
  await store.saveDeliveryTimes(setting)
  return setting
}
