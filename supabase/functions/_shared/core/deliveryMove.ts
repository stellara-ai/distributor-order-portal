/**
 * The office moves an order that is not invoiced to another delivery day, such as a
 * late one after calling the kitchen. The day the chef asked for is kept beside it.
 * Pure, no I/O; the browser and the use cases share these rules.
 */

import { type CancelRequest, cancelAsked } from './cancelRequest.ts'
import { mayDeliverOn } from './delivery.ts'
import type { IsoDate, Weekday } from './ordering.ts'
import { type OrderStatus, OrderStatusError } from './orderStatus.ts'

/** The office's change of day: the day the chef asked for, and when the office changed it. */
export interface MovedByOffice {
  from: IsoDate
  /** As an ISO timestamp. */
  at: string
}

interface Order {
  status: OrderStatus
  revision: number
  deliveryDate: IsoDate
  moved?: MovedByOffice
  cancelRequest?: CancelRequest
}

export class DeliveryMoveError extends Error {
  constructor(day: IsoDate) {
    super(`The office cannot move an order to ${day}.`)
    this.name = 'DeliveryMoveError'
  }
}

/** The day the chef asked for, whatever the office made of it. */
export function askedDay(order: Pick<Order, 'deliveryDate' | 'moved'>): IsoDate {
  return order.moved?.from ?? order.deliveryDate
}

/** Not invoiced, and not waiting for the office's answer to a cancel request. */
export function canMoveDelivery(order: Pick<Order, 'status' | 'cancelRequest'>): boolean {
  return order.status === 'sent' && !cancelAsked(order)
}

/** A chef's days, and today as well: the office knows whether the truck has left. */
export function mayMoveTo(day: IsoDate, today: IsoDate, deliveryWeekdays: readonly Weekday[]): boolean {
  if (day === today) return deliveryWeekdays.includes(new Date(`${day}T00:00:00Z`).getUTCDay() as Weekday)
  return mayDeliverOn(day, today, deliveryWeekdays)
}

/** The order on its new day, with the time the chef asked for. Moving it to the day it is already on changes nothing. */
export function moveDelivery<O extends Order>(
  order: O,
  day: IsoDate,
  { today, deliveryWeekdays, at }: { today: IsoDate; deliveryWeekdays: readonly Weekday[]; at: string },
): O {
  if (!canMoveDelivery(order)) throw new OrderStatusError(order.status, 'moved to another day')
  if (day === order.deliveryDate) return order
  if (!mayMoveTo(day, today, deliveryWeekdays)) throw new DeliveryMoveError(day)
  const from = askedDay(order)
  const moved: O = { ...order, deliveryDate: day, revision: order.revision + 1 }
  if (day === from) delete moved.moved
  else moved.moved = { from, at }
  return moved
}
