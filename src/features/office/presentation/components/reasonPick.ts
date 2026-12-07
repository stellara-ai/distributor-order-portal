import type { OtherRules } from '@core/actionReasons'
import type { ReasonPick } from '../../model'

/** The business's reasons as its sheets offer them: its own lists, else the app's usual ones, and its rules for Other. */
export interface ActionReasons extends OtherRules {
  cancel: readonly string[]
  correction: readonly string[]
}

/** Other, as a choice: never the same as any reason a business could type. */
export const OTHER = '\u0000other'

/** The reason chosen, as the server receives it. */
export const pickOf = (picked: string, typed: string): ReasonPick => (picked === OTHER ? { reason: typed.trim(), other: true } : { reason: picked, other: false })

/** Other was chosen and left without words where the business asks for them. */
export const wordsMissing = (picked: string, typed: string, otherNeedsWords: boolean): boolean => picked === OTHER && otherNeedsWords && typed.trim() === ''
