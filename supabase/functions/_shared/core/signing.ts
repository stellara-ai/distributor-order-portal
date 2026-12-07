/**
 * What is said of a delivery when an invoice is signed. Signing never changes the invoice.
 * Pure, no I/O; the browser and the use case share these rules.
 */

import * as z from 'zod'

import type { Thousandths } from './money.ts'
import type { IsoDate } from './ordering.ts'
import type { OrderStatus } from './orderStatus.ts'

/**
 * `signed_early`: signed before it was delivered, so it says nothing of what arrived.
 * `signed`: signed where the business asks no set question: with one of its own reasons, or none.
 * Either way it counts as delivered in full, and claims nothing more.
 */
export const outcomes = ['all_received', 'exceptions', 'not_checked', 'signed_on_paper', 'signed_early', 'signed'] as const
export type Outcome = (typeof outcomes)[number]

/** What a line that did not arrive whole says, where the business shows these. */
export const problems = ['short', 'damaged', 'refused'] as const
export type Problem = (typeof problems)[number]
/** `unticked`: left unticked where the business does not ask why; it changes nothing. */
export const lineProblemKinds = [...problems, 'unticked'] as const
export type LineProblemKind = (typeof lineProblemKinds)[number]

/**
 * The question before the signature (owner, 2026-12-06): the four set answers, the business's
 * own reasons, or none, straight to the signature.
 */
export const arrivals = ['presets', 'reasons', 'none'] as const
export type Arrival = (typeof arrivals)[number]

/** A reason a business offers for signing, and the comment anyone may add. */
export const REASON_MAX = 60
export const REASONS_MAX = 12
export const COMMENT_MAX = 280

/** How invoices are signed at one location, every level settled. */
export interface SigningRules {
  arrival: Arrival
  reasons: Reason[]
  /** The items may be checked one by one. */
  checkItems: boolean
  /** A line not ticked says short, damaged or refused, and why. The business's only. */
  problemTypes: boolean
}

/**
 * A reason, and what it means for the office (owner, 2026-12-06): All good, or Needs a look, which
 * flags the order until the office marks it handled. Either way it counts as delivered in full.
 */
export const reason = z.strictObject({ name: z.string().trim().min(1).max(REASON_MAX), needsLook: z.boolean() })
export type Reason = z.infer<typeof reason>

/** A list of reasons: each named once, whatever its capitals. */
export const reasonList = z
  .array(reason)
  .max(REASONS_MAX)
  .refine((reasons) => new Set(reasons.map(({ name }) => name.toLowerCase())).size === reasons.length)

/** Reasons as kept, read leniently: a malformed one is left out rather than losing the rest. */
export const keptReasons = z.array(z.unknown()).transform((items) => items.flatMap((item) => {
  const read = reason.safeParse(item)
  return read.success ? [read.data] : []
}))

/** A business's, a client's or a location's own answers; one left out is the level above's. */
export type SigningChoices = Partial<Omit<SigningRules, 'problemTypes'>>

/** The app's answers: as signing was before a business could choose. */
export const usualSigning: SigningRules = { arrival: 'presets', reasons: [], checkItems: true, problemTypes: true }

/** The rules in force: the location's answer, else its client's, else the business's, else the app's. */
export function signingRules(business: Partial<SigningRules>, client: SigningChoices = {}, location: SigningChoices = {}): SigningRules {
  const pick = <K extends keyof SigningChoices>(key: K): SigningRules[K] => (location[key] ?? client[key] ?? business[key] ?? usualSigning[key]) as SigningRules[K]
  return { arrival: pick('arrival'), reasons: pick('reasons'), checkItems: pick('checkItems'), problemTypes: business.problemTypes ?? usualSigning.problemTypes }
}

/** What is asked before the signature: a reasons list with nothing in it asks nothing. */
export function questionOf(rules: SigningRules): Arrival {
  return rules.arrival === 'reasons' && rules.reasons.length === 0 ? 'none' : rules.arrival
}

export interface InvoicedLine {
  id: string
  quantity: Thousandths
}

/** What was said of a line that did not arrive whole. */
export interface LineMark {
  problem: Problem
  /** How much did arrive, when it came short. */
  delivered: Thousandths
  reason: string
}

export interface LineProblem {
  invoiceItemId: string
  problem: LineProblemKind
  deliveredQuantity: Thousandths
  reason: string
}

/** Short means less than was invoiced came, and possibly none. */
export function isMarkComplete(line: InvoicedLine, mark: LineMark | undefined): boolean {
  if (!mark) return false
  return mark.problem !== 'short' || (Number.isSafeInteger(mark.delivered) && mark.delivered >= 0 && mark.delivered < line.quantity)
}

/** Ready to sign: every line ticked, or said how it came, where the business asks. */
export function checkDone(lines: readonly InvoicedLine[], arrived: ReadonlySet<string>, marks: Readonly<Record<string, LineMark>>, problemTypes: boolean): boolean {
  return !problemTypes || lines.every((line) => arrived.has(line.id) || isMarkComplete(line, marks[line.id]))
}

/** The lines that did not arrive whole; where the business does not ask why, the lines left unticked. */
export function lineProblems(lines: readonly InvoicedLine[], arrived: ReadonlySet<string>, marks: Readonly<Record<string, LineMark>>, problemTypes = true): LineProblem[] {
  return lines.flatMap(({ id }): LineProblem[] => {
    const mark = marks[id]
    if (arrived.has(id)) return []
    if (!problemTypes) return [{ invoiceItemId: id, problem: 'unticked', deliveredQuantity: 0, reason: '' }]
    if (!mark) return []
    return [{ invoiceItemId: id, problem: mark.problem, deliveredQuantity: mark.problem === 'short' ? mark.delivered : 0, reason: mark.reason.trim() }]
  })
}

/**
 * What may be signed now: nothing; what arrived; or either, the person saying whether it was
 * delivered (owner, 2026-12-04). Once signed before delivery, its arrival is recorded under that
 * signature: by the office or the driver any day, by the client from the delivery day.
 */
export type MaySign = 'nothing' | 'arrival' | 'either'

export function maySign(
  { status, issued, deliveryDate, signedEarly }: { status: OrderStatus; issued: boolean; deliveryDate: IsoDate; signedEarly: boolean },
  { role, clientSigning, today }: { role: 'staff' | 'client'; clientSigning: boolean; today: IsoDate },
): MaySign {
  if (!issued || status !== 'confirmed') return 'nothing'
  if (role === 'client' && !clientSigning) return 'nothing'
  if (!signedEarly) return 'either'
  return role === 'staff' || today >= deliveryDate ? 'arrival' : 'nothing'
}

/**
 * The signature on the invoice issued now, given before it was delivered: the order waits for its
 * delivery to be recorded, under that signature. One given before the order was last confirmed
 * went with an invoice voided or revised since, and counts no more.
 */
export function signatureAhead<T extends { outcome: Outcome; signedAt: string }>(order: { status: OrderStatus; confirmedAt?: string; signed?: readonly T[] }): T | undefined {
  if (order.status !== 'confirmed' || !order.confirmedAt) return undefined
  const since = order.confirmedAt
  return order.signed?.filter(({ outcome, signedAt }) => outcome === 'signed_early' && signedAt >= since).at(-1)
}
