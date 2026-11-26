import type { PastOrder } from '@core/order'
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

export interface TimelineEntry {
  /** ISO timestamp. */
  at: string
  /** The person; absent when it was the office. */
  by?: string
  action: TimelineAction
  /** For `dayChanged`: the day the order had before. */
  from?: string
}

const signedAs: Record<Outcome, TimelineAction> = {
  all_received: 'signed',
  exceptions: 'signedWithProblems',
  not_checked: 'signedNotChecked',
  signed_on_paper: 'deliveredOnPaper',
  signed_early: 'signedEarly',
}

/** When the office last changed or added a line, if it did. */
function officeEdit(order: PastOrder): string | undefined {
  const times = [...order.lines, ...order.requests].flatMap((line) => [line.change?.changedAt, line.added?.at]).filter((at): at is string => Boolean(at))
  return times.sort().at(-1)
}

/** Everything known to have happened to the order, oldest first. */
export function orderTimeline(order: PastOrder): TimelineEntry[] {
  const entries: TimelineEntry[] = [{ at: order.sentAt, by: order.placedBy.name, action: 'ordered' }]
  if (order.chefChange) entries.push({ at: order.chefChange.at, by: order.chefChange.by, action: 'changed' })
  if (order.cancelRequest) {
    entries.push({ at: order.cancelRequest.at, by: order.cancelRequest.by, action: 'cancelAsked' })
    if (order.cancelRequest.keptAt) entries.push({ at: order.cancelRequest.keptAt, action: 'cancelDeclined' })
  }
  const edited = officeEdit(order)
  if (edited) entries.push({ at: edited, action: 'productsChanged' })
  if (order.moved) entries.push({ at: order.moved.at, action: 'dayChanged', from: order.moved.from })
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
