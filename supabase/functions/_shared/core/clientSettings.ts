/**
 * A client's and its locations' own settings as screens and agents read them: each beside the
 * business's, and null where the client or location uses the business's. Pure, no I/O.
 */
import type { ChefEvent } from './notifications.ts'

export interface ClientSettings {
  defaults: { clientSigns: boolean; seesChanges: boolean; allowances: Record<ChefEvent, boolean> }
  client: { clientSigns: boolean | null }
  locations: { id: string; seesChanges: boolean | null; allowances: Partial<Record<ChefEvent, boolean>> }[]
}

/** The value in force: the client's or location's own, else the business's. */
export const inForce = (own: boolean | null | undefined, business: boolean): boolean => own ?? business
