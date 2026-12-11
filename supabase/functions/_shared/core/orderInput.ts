/**
 * What the screens send to the use cases. The server checks it here before anything else.
 * Names and people are never part of it, and a price only where the office sets a missing one.
 */

import * as z from 'zod'

import { deliveryPeriods } from './delivery.ts'
import { removalReasons } from './orderChanges.ts'
import { COMMENT_MAX, lineProblemKinds, outcomes, REASON_MAX } from './signing.ts'

/** In thousandths, as everywhere. Far above any order, and within what the database holds. */
const quantity = z.number().int().positive().max(100_000_000)
const day = z.iso.date()
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const time = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('period'), period: z.enum(deliveryPeriods) }),
  z.object({ kind: z.literal('exact'), at: clock }),
])

const noneTwice = (ids: string[]) => new Set(ids).size === ids.length

export const submissionInput = z.object({
  submitKey: z.uuid(),
  locationId: z.uuid(),
  deliveryDate: day,
  deliveryTime: time.nullable(),
  note: z.string().max(500),
  lines: z.array(z.object({ productId: z.uuid(), quantity })).max(1000).refine((lines) => noneTwice(lines.map((line) => line.productId))),
  requests: z
    .array(z.object({ id: z.uuid(), text: z.string().trim().min(1).max(200), quantity }))
    .max(100)
    .refine((requests) => noneTwice(requests.map((request) => request.id))),
  /** The favorite it was filled from, so the favorite's card can say when it was last ordered. */
  favoriteId: z.uuid().optional(),
})
export type SubmissionInput = z.infer<typeof submissionInput>

/** A change may take an order's last product away only by leaving another: that rule is `applyChefChange`'s. */
export const changeInput = submissionInput.extend({ reference: z.string().min(1).max(20), revision: z.number().int().positive() })
export type ChangeInput = z.infer<typeof changeInput>

export const cancelInput = z.object({ locationId: z.uuid(), reference: z.string().min(1).max(20), cancel: z.boolean() })
export type CancelInput = z.infer<typeof cancelInput>

const target = z.discriminatedUnion('kind', [z.object({ kind: z.literal('product'), productId: z.uuid() }), z.object({ kind: z.literal('request'), requestId: z.uuid() })])
/** Whole cents above zero. */
const price = z.number().int().positive().max(100_000_000)
const reference = z.string().min(1).max(20)
const seen = { reference, revision: z.number().int().positive() }

export const editLineInput = z.object({
  ...seen,
  edit: z.object({
    target,
    quantity: z.number().int().nonnegative().max(100_000_000),
    reason: z.enum(removalReasons).optional(),
    unitPrice: price.optional(),
    savePriceForClient: z.boolean().optional(),
  }),
})
export const addLineInput = z.object({
  ...seen,
  line: z.object({
    product: z.discriminatedUnion('kind', [z.object({ kind: z.literal('catalog'), productId: z.uuid() }), z.object({ kind: z.literal('new'), name: z.string().trim().min(1).max(200) })]),
    quantity,
    unitPrice: price.optional(),
    savePriceForClient: z.boolean().optional(),
    substitutes: target.optional(),
  }),
})
export const answerCancelInput = z.object({ ...seen, cancel: z.boolean() })
/** The business cancels an order itself, with the reason the customer is told. */
/** The business cancels; the reason is optional (owner, 2026-12-04), an empty one is none. */
/** `other`: the reason given is Other's own words, or none: the business may ask for words (owner, 2026-12-06). */
export const cancelByBusinessInput = z.object({ ...seen, reason: z.string().trim().max(200).optional().transform((said) => said || undefined), other: z.boolean().optional() })
export const moveDeliveryInput = z.object({ ...seen, day })
/** Marks what an order needed looked at handled; no revision, as nothing on the order changes. */
export const handleLookInput = z.object({ reference })
export const confirmInput = z.object(seen)
/** Correct an issued invoice, saying why; the method only when the business asks each time. */
/** `cancel`: void the invoice and cancel the order in one step; only with voiding, and the reason is the cancel's (at most 200). */
export const correctInvoiceInput = z
  .object({ ...seen, reason: z.string().trim().max(500), method: z.enum(['void_and_replace', 'revise']).optional(), cancel: z.boolean().optional(), other: z.boolean().optional() })
  .refine((input) => !input.cancel || (input.method !== 'revise' && input.reason.length <= 200))
/** The confirmation it takes back, as the screen knows it, so it never takes back a later one. */
export const undoInput = z.object({ reference, confirmedAt: z.iso.datetime({ offset: true }).optional() })
export const printInput = z.object({ reference, printerId: z.uuid(), submitKey: z.uuid() })
const range = z.object({ offered: z.boolean(), from: clock, to: clock })
export const deliveryTimesInput = z.object({ periods: z.object({ morning: range, afternoon: range, evening: range }), exact: range })

/** Images arrive as base64: a signature is a small drawing, a photo is made smaller before it is sent. */
export const deliveryInput = z
  .object({
    reference,
    locationId: z.uuid(),
    submitKey: z.uuid(),
    outcome: z.enum(outcomes),
    checkMode: z.enum(['skipped', 'one_by_one', 'select_all']).optional(),
    signer: z.union([z.object({ contactId: z.uuid() }), z.object({ name: z.string().trim().min(2).max(80), email: z.email().max(254).optional() })]).optional(),
    /** One of the location's own reasons, where it asks for one. */
    reason: z.string().trim().min(1).max(REASON_MAX).optional(),
    /** Anything else to say, printed on the signed copy. */
    comment: z.string().trim().max(COMMENT_MAX).optional(),
    signature: z.base64().max(700_000).optional(),
    photo: z.base64().max(4_000_000).optional(),
    /** Under the signature the client already gave. */
    useEarly: z.boolean(),
    signedAt: z.iso.datetime({ offset: true }),
    items: z
      .array(z.object({ invoiceItemId: z.uuid(), problem: z.enum(lineProblemKinds), deliveredQuantity: z.number().int().nonnegative(), reason: z.string().trim().max(200) }))
      .max(1000)
      .refine((items) => noneTwice(items.map((item) => item.invoiceItemId))),
  })
  .refine((said) => said.outcome === 'signed_on_paper' || said.useEarly || (said.signature !== undefined && said.signer !== undefined))
  .refine((said) => (said.outcome === 'exceptions') === said.items.length > 0)
  .refine((said) => said.reason === undefined || said.outcome === 'signed')

/** Why a use case said no, as the screen receives it. */
export const refusals = ['not_signed_in', 'invalid', 'not_allowed', 'stale', 'closed', 'invoiced', 'not_invoiceable', 'undo_expired', 'not_issued', 'number_used', 'last_office_member', 'last_manager', 'in_use', 'needs_confirmation', 'too_many', 'failed', 'role_kind', 'drives_route'] as const
export type Refusal = (typeof refusals)[number]

/** Empty, or shaped like an email address: what a screen checks before the server's stricter test. */
export function looksLikeEmail(text: string): boolean {
  const typed = text.trim()
  return typed === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)
}

export class RefusedError extends Error {
  constructor(readonly refusal: Refusal, message: string = refusal) {
    super(message)
    this.name = 'RefusedError'
  }
}
