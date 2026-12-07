/**
 * Why the office cancels an order or voids or revises an invoice (owner, 2026-12-06): the business's
 * own list of reasons for each, with Other always last, and whether Other needs words. A cancel may
 * go without a reason; a void or a revision always has one, Other alone where the business allows.
 * Pure, no I/O.
 */

import * as z from 'zod'

/** A reason for an office action, as the business words it. */
export const ACTION_REASON_MAX = 60
export const ACTION_REASONS_MAX = 12

/** A business's own list: each named once, whatever its capitals. */
export const actionReasonList = z
  .array(z.string().trim().min(1).max(ACTION_REASON_MAX))
  .max(ACTION_REASONS_MAX)
  .refine((reasons) => new Set(reasons.map((reason) => reason.toLowerCase())).size === reasons.length)

/** Whether Other needs words: for a cancel, no until the business says so; for a void or a revision, yes until it says not. */
export interface OtherRules {
  cancelOtherWords: boolean
  correctionOtherWords: boolean
}
export const usualOtherRules: OtherRules = { cancelOtherWords: false, correctionOtherWords: true }

/** The business's answers as kept: any it has not given are the app's. Unreadable, none. */
export const keptActionReasons = z
  .object({
    cancel: z.array(z.string()).optional(),
    correction: z.array(z.string()).optional(),
    cancelOtherWords: z.boolean().optional(),
    correctionOtherWords: z.boolean().optional(),
  })
  .catch({})
export type KeptActionReasons = z.infer<typeof keptActionReasons>

/** The rules for Other in force: the business's, else the app's. */
export const otherRulesOf = (kept: KeptActionReasons): OtherRules => ({
  cancelOtherWords: kept.cancelOtherWords ?? usualOtherRules.cancelOtherWords,
  correctionOtherWords: kept.correctionOtherWords ?? usualOtherRules.correctionOtherWords,
})

/** What Other is called where it stands alone as a reason: in the business's document language. */
export const otherWord = { en: 'Other', es: 'Otro' } as const

/** Other was chosen and left without words where the business asks for them. */
export class OtherNeedsWordsError extends Error {
  constructor() {
    super('Other needs its own words here.')
  }
}

/** A reason was needed and none was given. */
export class ReasonNeededError extends Error {
  constructor() {
    super('A reason is needed.')
  }
}

/**
 * The reason kept for a cancel: one of the list, Other's own words, or none. Other left without
 * words is no reason, where the business allows it.
 */
export function cancelReason({ reason, other }: { reason?: string; other?: boolean }, rules: OtherRules): string | undefined {
  const said = reason?.trim() || undefined
  if (other && !said && rules.cancelOtherWords) throw new OtherNeedsWordsError()
  return said
}

/**
 * The reason kept for a void or a revision, which always has one: one of the list, Other's own
 * words, or Other alone, in the business's language, where the business allows it.
 */
export function correctionReason({ reason, other }: { reason?: string; other?: boolean }, rules: OtherRules, language: keyof typeof otherWord): string {
  const said = reason?.trim()
  if (said) return said
  if (!other) throw new ReasonNeededError()
  if (rules.correctionOtherWords) throw new OtherNeedsWordsError()
  return otherWord[language]
}
