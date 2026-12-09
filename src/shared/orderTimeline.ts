import { orderDifferences } from '@core/chefChanges'
import { eventOfStep, type OrderEvent } from '@core/events'
import type { DeliveryTime } from '@core/delivery'
import type { Thousandths } from '@core/money'
import type { LocalizedText, PastOrder } from '@core/order'
import type { RemovalReason } from '@core/orderChanges'
import type { IsoDate } from '@core/ordering'
import type { LineProblemKind, Outcome } from '@core/signing'

import { type HistoryRecord, type InvoiceRef, isMemoStep, type MoneyStep, type OrderSnapshot } from './orderHistory'

/** What happened to an order. Each is said the same way: when, who, what. */
export type TimelineAction =
  | 'ordered'
  | 'canceled'
  | 'canceledByBusiness'
  | 'invoiceUndone'
  | 'changed'
  | 'cancelAsked'
  | 'cancelWithdrawn'
  | 'cancelDeclined'
  | 'productsChanged'
  | 'dayChanged'
  | 'invoiced'
  | 'invoiceVoided'
  | 'invoiceCorrecting'
  | 'invoiceReissued'
  | 'invoiceRevised'
  | 'signedEarly'
  | 'signed'
  | 'signedWithProblems'
  | 'signedNotChecked'
  | 'signedFor'
  | 'deliveredOnPaper'
  | 'delivered'
  | 'paidPart'
  | 'paidInFull'
  | 'paymentTakenOff'
  | 'credited'
  | 'creditVoided'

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
  | { kind: 'reason'; text: string }
  | { kind: 'price'; item: ChangedItem; from: number | null; to: number | null }
  /** Sent on its own by a favorite. */
  | { kind: 'scheduled'; favorite: string; setBy: string }

/** The event of the order each step of the timeline belongs to, as Notifications and events names it. */
export const eventOfAction: Record<TimelineAction, OrderEvent> = {
  ordered: 'ordered',
  changed: 'changed',
  productsChanged: 'products_changed',
  dayChanged: 'day_changed',
  cancelAsked: 'cancel_asked',
  cancelWithdrawn: 'cancel_withdrawn',
  cancelDeclined: 'kept',
  canceled: 'canceled',
  canceledByBusiness: 'canceled_by_business',
  invoiced: 'invoiced',
  invoiceUndone: 'invoice_undone',
  invoiceVoided: 'invoice_voided',
  invoiceCorrecting: 'invoice_corrected',
  invoiceReissued: 'invoice_corrected',
  invoiceRevised: 'invoice_corrected',
  signedEarly: 'delivered',
  signed: 'delivered',
  signedWithProblems: 'delivered',
  signedNotChecked: 'delivered',
  signedFor: 'delivered',
  deliveredOnPaper: 'delivered',
  delivered: 'delivered',
  paidPart: 'payment',
  paidInFull: 'payment',
  paymentTakenOff: 'payment_taken_off',
  credited: 'credit',
  creditVoided: 'credit_voided',
}

/** The events whose steps the reader's business tucks away: the office's, under Show all steps. */
export function tuckedEvents(records: readonly HistoryRecord[]): Set<OrderEvent> {
  return new Set(records.filter((record) => record.tucked).flatMap((record) => eventOfStep(record.action) ?? []))
}

export interface TimelineEntry {
  /** ISO timestamp. */
  at: string
  /** The person; absent when it was the office. */
  by?: string
  action: TimelineAction
  /** The invoice the step is about, to open it from the history. */
  invoice?: InvoiceRef
  /** The payment or credit memo a money step is about, to open it from the history. */
  money?: MoneyStep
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
  signed: 'signedFor',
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

/** Signed and delivered, from the order's own records of the door. */
function doorEntries(order: PastOrder): TimelineEntry[] {
  const entries: TimelineEntry[] = (order.signed ?? []).map((record) => ({ at: record.signedAt, ...(record.signerName ? { by: record.signerName } : {}), action: signedAs[record.outcome] }))
  // Delivered without a record of it: the office marked it.
  if (order.deliveredAt && !(order.signed ?? []).some(({ outcome }) => outcome !== 'signed_early')) entries.push({ at: order.deliveredAt, action: 'delivered' })
  return entries
}

const MILESTONES: ReadonlySet<TimelineAction> = new Set(['ordered', 'invoiced', 'signedEarly', 'signed', 'signedWithProblems', 'signedNotChecked', 'signedFor', 'deliveredOnPaper', 'delivered'])

type SnapshotItem = OrderSnapshot['items'][number]
const itemKey = (item: SnapshotItem) => item.product_id ?? `request:${item.name_en}`
const itemName = (item: SnapshotItem): ChangedItem => (item.product_id ? { en: item.name_en, es: item.name_es } : item.name_en)

/** What one step did, from the order before it to the order it left. */
export function snapshotDetails(before: OrderSnapshot, after: OrderSnapshot): ChangeDetail[] {
  const earlier = new Map(before.items.map((item) => [itemKey(item), item]))
  const later = new Map(after.items.map((item) => [itemKey(item), item]))
  const byId = new Map(after.items.map((item) => [item.id, item]))
  const details: ChangeDetail[] = []
  for (const key of new Set([...earlier.keys(), ...later.keys()])) {
    const was = earlier.get(key)
    const is = later.get(key)
    const item = itemName((is ?? was) as SnapshotItem)
    const from = was?.quantity ?? 0
    const to = is?.quantity ?? 0
    if (from === 0 && to > 0) {
      const instead = is?.substitutes ? byId.get(is.substitutes) : undefined
      details.push({ kind: 'added', item, quantity: to, ...(instead ? { instead: itemName(instead) } : {}) })
    } else if (from > 0 && to === 0) {
      const reason = is?.removal_reason as RemovalReason | null | undefined
      details.push({ kind: 'removed', item, ...(reason ? { reason } : {}) })
    } else if (from !== to) details.push({ kind: 'quantity', item, from, to })
    else if (was && is && was.unit_price_cents !== is.unit_price_cents) details.push({ kind: 'price', item, from: was.unit_price_cents, to: is.unit_price_cents })
  }
  if (before.delivery_date !== after.delivery_date) details.push({ kind: 'day', from: before.delivery_date, to: after.delivery_date })
  if (JSON.stringify(before.delivery_time) !== JSON.stringify(after.delivery_time)) {
    // The database keeps the same shape the app writes.
    const time = (value: unknown) => (value ? (value as DeliveryTime) : undefined)
    const from = time(before.delivery_time)
    const to = time(after.delivery_time)
    details.push({ kind: 'time', ...(from ? { from } : {}), ...(to ? { to } : {}) })
  }
  if (before.note !== after.note) details.push({ kind: 'note' })
  return details
}

const stepActions: Record<string, TimelineAction> = {
  submit_order: 'ordered',
  change_order: 'changed',
  edit_line: 'productsChanged',
  add_line: 'productsChanged',
  move_delivery: 'dayChanged',
  ask_to_cancel: 'cancelAsked',
  withdraw_cancel: 'cancelWithdrawn',
  keep_order: 'cancelDeclined',
  cancel_order: 'canceled',
  office_cancel: 'canceledByBusiness',
  confirm_order: 'invoiced',
  undo_confirm: 'invoiceUndone',
}

/** Every step as it happened, with who did it, from records that keep the order each step left. */
function recordEntries(order: PastOrder, records: readonly HistoryRecord[]): TimelineEntry[] {
  const entries: TimelineEntry[] = []
  let previous: OrderSnapshot | undefined
  for (const record of records) {
    const action = stepActions[record.action]
    if (action) {
      // Against the order just before the step, even one not shown here; else the last one shown.
      const base = record.before ?? previous
      const details: ChangeDetail[] = action !== 'ordered' && base && record.after ? snapshotDetails(base, record.after) : []
      // The business's own cancel says why.
      if (action === 'canceledByBusiness' && record.after?.cancel_reason) details.push({ kind: 'reason', text: record.after.cancel_reason })
      const last = entries.at(-1)
      // The office's line changes made in one sitting by one person are one entry.
      if (action === 'productsChanged' && last?.action === 'productsChanged' && last.by === record.byName && Date.parse(record.at) - Date.parse(last.at) <= SITTING_MS) {
        last.at = record.at
        last.details = [...(last.details ?? []), ...details]
      } else entries.push({ at: record.at, ...(record.byName ? { by: record.byName } : {}), action, ...(details.length > 0 ? { details } : {}) })
    }
    if (record.after) previous = record.after
  }
  return [...entries, ...doorEntries(order)].sort((a, b) => a.at.localeCompare(b.at))
}

/**
 * Everything known to have happened to the order, oldest first. With its records (`order_history`), every step
 * as it happened; with none readable, as where the location does not show changes, only ordered, invoiced and
 * delivered; without them asked for, as much as the order itself tells.
 */
export function orderTimeline(order: PastOrder, records?: readonly HistoryRecord[]): TimelineEntry[] {
  const entries = stepsOf(order, records)
  // An order a favorite sent on its own says so on its first step, with who set it.
  const first = order.scheduled && entries.find((entry) => entry.action === 'ordered')
  if (first && order.scheduled) first.details = [{ kind: 'scheduled', ...order.scheduled }, ...(first.details ?? [])]
  return entries
}

function stepsOf(order: PastOrder, records?: readonly HistoryRecord[]): TimelineEntry[] {
  if (records && records.length === 0) return summaryTimeline(order).filter(({ action }) => MILESTONES.has(action))
  // Records keep each step's order from 2026-11-26; an order sent before then tells its own story, and its
  // records add what the order cannot say: when it was canceled, and an invoice taken back.
  if (records?.some(({ action, after }) => action === 'submit_order' && after)) return withInvoices(recordEntries(order, records), records)
  const told = (records ?? []).flatMap((record): TimelineEntry[] => {
    const action = stepActions[record.action]
    return action === 'canceled' || action === 'invoiceUndone' ? [{ at: record.at, ...(record.byName ? { by: record.byName } : {}), action }] : []
  })
  return withInvoices([...summaryTimeline(order), ...told].sort((a, b) => a.at.localeCompare(b.at)), records ?? [])
}

const invoiceSteps: Record<string, TimelineAction> = {
  void_invoice: 'invoiceVoided',
  open_revision: 'invoiceCorrecting',
  reissue_invoice: 'invoiceReissued',
  revise_invoice: 'invoiceRevised',
}

/**
 * Every audit step the order's history shows, by the step it shows as. Each must belong to the event
 * the step tells of (owner, 2026-12-09: whatever the order's history records is something people can
 * be told of); a test holds the two together.
 */
export const shownSteps: Readonly<Record<string, TimelineAction>> = {
  ...stepActions,
  issue_invoice: 'invoiced',
  ...invoiceSteps,
  record_delivery: 'signed',
  payment_applied: 'paidPart',
  payment_reversed: 'paymentTakenOff',
  credit_memo_issued: 'credited',
  credit_memo_voided: 'creditVoided',
}

/**
 * A money step: a payment put on the invoice (paid in full when it owed nothing after), a payment
 * taken off it, a credit memo issued or voided.
 */
function moneyAction({ action, money }: HistoryRecord): TimelineAction | undefined {
  if (!money) return undefined
  if (isMemoStep(money)) return action === 'credit_memo_issued' ? 'credited' : action === 'credit_memo_voided' ? 'creditVoided' : undefined
  if (action === 'payment_applied') return money.owedAfterCents === 0 ? 'paidInFull' : 'paidPart'
  return action === 'payment_reversed' ? 'paymentTakenOff' : undefined
}

/**
 * Each invoice step names its invoice, so the history opens it, and each money step its payment or memo: an issued invoice goes on the
 * "Invoiced" before it (Invoice is pressed, the number follows when the time to undo has passed);
 * a void, a revision opened, a reissue and a revision are steps of their own, with why.
 */
export function withInvoices(entries: TimelineEntry[], records: readonly HistoryRecord[]): TimelineEntry[] {
  const all = entries.map((entry) => ({ ...entry }))
  for (const record of records) {
    const by = record.byName ? { by: record.byName } : {}
    const money = moneyAction(record)
    if (money && record.money) {
      all.push({ at: record.at, ...by, action: money, money: record.money })
      continue
    }
    const { invoice } = record
    if (!invoice) continue
    if (record.action === 'issue_invoice') {
      const pressed = all.filter((entry) => entry.action === 'invoiced' && !entry.invoice && entry.at <= record.at).at(-1)
      if (pressed) pressed.invoice = invoice
      else all.push({ at: record.at, ...by, action: 'invoiced', invoice })
      continue
    }
    const action = invoiceSteps[record.action]
    if (!action) continue
    const reason: ChangeDetail[] = invoice.reason && action !== 'invoiceReissued' ? [{ kind: 'reason', text: invoice.reason }] : []
    all.push({ at: record.at, ...by, action, invoice, ...(reason.length > 0 ? { details: reason } : {}) })
  }
  return all.sort((a, b) => a.at.localeCompare(b.at))
}

function summaryTimeline(order: PastOrder): TimelineEntry[] {
  const entries: TimelineEntry[] = [{ at: order.sentAt, by: order.placedBy.name, action: 'ordered' }]
  if (order.chefChange) entries.push({ at: order.chefChange.at, by: order.chefChange.by, action: 'changed', details: chefDetails(order) })
  if (order.cancelRequest) {
    entries.push({ at: order.cancelRequest.at, by: order.cancelRequest.by, action: 'cancelAsked' })
    if (order.cancelRequest.keptAt) entries.push({ at: order.cancelRequest.keptAt, action: 'cancelDeclined' })
  }
  entries.push(...officeEntries(order))
  if (order.moved) entries.push({ at: order.moved.at, action: 'dayChanged', details: [{ kind: 'day', from: order.moved.from, to: order.deliveryDate }] })
  if (order.confirmedAt) entries.push({ at: order.confirmedAt, action: 'invoiced' })
  entries.push(...doorEntries(order))
  return entries.sort((a, b) => a.at.localeCompare(b.at))
}

/** A tag of what went wrong at the door. */
export type DoorTag = LineProblemKind | 'notChecked'

/** What went wrong at the door, as tags: each kind of problem once, and whether it was signed without checking. Empty when all arrived. */
export function deliveryProblems(order: PastOrder): DoorTag[] {
  const arrival = (order.signed ?? []).filter(({ outcome }) => outcome !== 'signed_early').at(-1)
  if (!arrival) return []
  if (arrival.outcome === 'not_checked') return ['notChecked']
  const kinds: LineProblemKind[] = ['short', 'damaged', 'refused', 'unticked']
  return kinds.filter((kind) => arrival.problems.some(({ problem }) => problem === kind))
}
