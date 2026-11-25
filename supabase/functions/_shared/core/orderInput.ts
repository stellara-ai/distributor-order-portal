/**
 * What a chef's screen sends when it sends, changes or asks to cancel an order. The server
 * checks it here before anything else: prices, names and people are never part of it.
 */

import * as z from 'zod'

import { deliveryPeriods } from './delivery.ts'

/** In thousandths, as everywhere. Far above any order, and within what the database holds. */
const quantity = z.number().int().positive().max(100_000_000)
const day = z.iso.date()
const time = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('period'), period: z.enum(deliveryPeriods) }),
  z.object({ kind: z.literal('exact'), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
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

/** Why a use case said no, as the screen receives it. */
export const refusals = ['not_signed_in', 'invalid', 'not_allowed', 'stale', 'closed', 'failed'] as const
export type Refusal = (typeof refusals)[number]

export class RefusedError extends Error {
  constructor(readonly refusal: Refusal, message: string = refusal) {
    super(message)
    this.name = 'RefusedError'
  }
}
