import { orderDifferences } from '@core/chefChanges'
import type { DeliveryTime } from '@core/delivery'
import type { Thousandths } from '@core/money'
import type { LocalizedText, PastOrder } from '@core/order'
import type { RemovalReason } from '@core/orderChanges'
import type { IsoDate } from '@core/ordering'
import type { Outcome, Problem } from '@core/signing'

/** What happened to an order. Each is said the same way: when, who, what. */
export type TimelineAction =
  | 'ordered'
  | 'changed'
  | 'cancelAsked'
  | 'cancelDeclined'
  | 'productsChanged'
  | 'dayChanged'
  | 'invoiced'
  | 'signedEarly'
  | 'signed'
  | 'signedWithProblems'
  | 'signedNotChecked'
  | 'deliveredOnPaper'
  | 'delivered'

/** A product by its names, or a request by the words the chef wrote. */
export type ChangedItem = LocalizedText | string

/** One thing a change did, in as few words as the screen can say it. */
export type ChangeDetail =
  | { kind: 'quantity'; item: ChangedItem; from: Thousandths; to: Thousandths }
  | { kind: 'added'; item: ChangedItem; quantity: Thousandths; instead?: ChangedItem }
  | { kind: 'removed'; item: ChangedItem; reason?: RemovalReason }
  | { kind: 'day'; from: IsoDate; to: IsoDate }
  | { kind: 'time'; from?: DeliveryTime; to?: DeliveryTime }
  | { kind: 'note' }

export interface TimelineEntry {
  /** ISO timestamp. */
  at: string
  /** The person; absent when it was the office. */
  by?: string
  action: TimelineAction
  /** What changed, for a change. */
  details?: ChangeDetail[]
}

/** Office changes this close together are one sitting, said as one entry. */
const SITTING_MS = 5 * 60_000

const signedAs: Record<Outcome, TimelineAction> = {
  all_received: 'signed',
  exceptions: 'signedWithProblems',
  not_checked: 'signedNotChecked',
  signed_on_paper: 'deliveredOnPaper',
  signed_early: 'signedEarly',
}

/** A quantity change, or what reads better than one: added from nothing, or taken out. */
function quantityDetail(item: ChangedItem, from: Thousandths, to: Thousandths): ChangeDetail {
  if (from === 0) return { kind: 'added', item, quantity: to }
  return to === 0 ? { kind: 'removed', item } : { kind: 'quantity', item, from, to }
}

/** What the chef changed, from the order as first sent to the order as the chef left it. */
function chefDetails(order: PastOrder): ChangeDetail[] {
  if (!order.chefChange) return []
  const { lines, requests, day, time, note } = orderDifferences(order.chefChange.before, order)
  return [
    ...lines.map(({ line, from, to }) => quantityDetail(line.name, from, to)),
    ...requests.map(({ request, from, to }) => quantityDetail(request.text, from, to)),
    ...(day ? [{ kind: 'day' as const, ...day }] : []),
    ...(time ? [{ kind: 'time' as const, ...(time.from ? { from: time.from } : {}), ...(time.to ? { to: time.to } : {}) }] : []),
    ...(note ? [{ kind: 'note' as const }] : []),
  ]
}

/** What the office changed on the lines, each when it did it, grouped into sittings. */
function officeEntries(order: PastOrder): TimelineEntry[] {
  const all = [
    ...order.lines.map((line) => ({ id: line.productId, item: line.name as ChangedItem, line })),
    ...order.requests.map((request) => ({ id: request.id, item: request.text as ChangedItem, line: request })),
  ]
  const named = new Map(all.map(({ id, item }) => [id, item]))
  const changes = all
    .flatMap(({ item, line }): { at: string; detail: ChangeDetail }[] => {
      if (line.added) {
        const instead = line.added.substitutes ? named.get(line.added.substitutes) : undefined
        return [{ at: line.added.at, detail: { kind: 'added', item, quantity: line.quantity, ...(instead ? { instead } : {}) } }]
      }
      if (!line.change) return []
      const detail: ChangeDetail =
        line.quantity === 0 ? { kind: 'removed', item, ...(line.change.reason ? { reason: line.change.reason } : {}) } : { kind: 'quantity', item, from: line.change.originalQuantity, to: line.quantity }
      return [{ at: line.change.changedAt, detail }]
    })
    .sort((a, b) => a.at.localeCompare(b.at))
  const sittings: TimelineEntry[] = []
  for (const { at, detail } of changes) {
    const last = sittings.at(-1)
    if (last && Date.parse(at) - Date.parse(last.at) <= SITTING_MS) {
      last.at = at
      last.details?.push(detail)
    } else sittings.push({ at, action: 'productsChanged', details: [detail] })
  }
  return sittings
}

/** Everything known to have happened to the order, oldest first. */
export function orderTimeline(order: PastOrder): TimelineEntry[] {
  const entries: TimelineEntry[] = [{ at: order.sentAt, by: order.placedBy.name, action: 'ordered' }]
  if (order.chefChange) entries.push({ at: order.chefChange.at, by: order.chefChange.by, action: 'changed', details: chefDetails(order) })
  if (order.cancelRequest) {
    entries.push({ at: order.cancelRequest.at, by: order.cancelRequest.by, action: 'cancelAsked' })
    if (order.cancelRequest.keptAt) entries.push({ at: order.cancelRequest.keptAt, action: 'cancelDeclined' })
  }
  entries.push(...officeEntries(order))
  if (order.moved) entries.push({ at: order.moved.at, action: 'dayChanged', details: [{ kind: 'day', from: order.moved.from, to: order.deliveryDate }] })
  if (order.confirmedAt) entries.push({ at: order.confirmedAt, action: 'invoiced' })
  for (const record of order.signed ?? []) {
    entries.push({ at: record.signedAt, ...(record.signerName ? { by: record.signerName } : {}), action: signedAs[record.outcome] })
  }
  // Delivered without a record of it: the office marked it.
  if (order.deliveredAt && !(order.signed ?? []).some(({ outcome }) => outcome !== 'signed_early')) {
    entries.push({ at: order.deliveredAt, action: 'delivered' })
  }
  return entries.sort((a, b) => a.at.localeCompare(b.at))
}

/** What went wrong at the door, as tags: each kind of problem once, and whether it was signed without checking. Empty when all arrived. */
export function deliveryProblems(order: PastOrder): (Problem | 'notChecked')[] {
  const arrival = (order.signed ?? []).filter(({ outcome }) => outcome !== 'signed_early').at(-1)
  if (!arrival) return []
  if (arrival.outcome === 'not_checked') return ['notChecked']
  const kinds: Problem[] = ['short', 'damaged', 'refused']
  return kinds.filter((kind) => arrival.problems.some(({ problem }) => problem === kind))
}
