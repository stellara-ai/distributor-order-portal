/**
 * What the screens send to the use cases. The server checks it here before anything else.
 * Names and people are never part of it, and a price only where the office sets a missing one.
 */

import * as z from 'zod'

import { deliveryPeriods } from './delivery.ts'
import { removalReasons } from './orderChanges.ts'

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
export const moveDeliveryInput = z.object({ ...seen, day })
export const confirmInput = z.object(seen)
/** The confirmation it takes back, as the screen knows it, so it never takes back a later one. */
export const undoInput = z.object({ reference, confirmedAt: z.iso.datetime({ offset: true }).optional() })
export const printInput = z.object({ reference, printerId: z.uuid(), submitKey: z.uuid() })
const range = z.object({ offered: z.boolean(), from: clock, to: clock })
export const deliveryTimesInput = z.object({ periods: z.object({ morning: range, afternoon: range, evening: range }), exact: range })

/** Why a use case said no, as the screen receives it. */
export const refusals = ['not_signed_in', 'invalid', 'not_allowed', 'stale', 'closed', 'invoiced', 'not_invoiceable', 'undo_expired', 'failed'] as const
export type Refusal = (typeof refusals)[number]

export class RefusedError extends Error {
  constructor(readonly refusal: Refusal, message: string = refusal) {
    super(message)
    this.name = 'RefusedError'
  }
}
