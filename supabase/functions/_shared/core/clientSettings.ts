/**
 * A client's and its locations' own settings as screens and agents read them: each beside the
 * business's, and null where the client or location uses the business's. Pure, no I/O.
 */
import type { ChefEvent } from './notifications.ts'

export interface ClientSettings {
  /**
   * `everyone`: every person at a location is told of its orders, not only the one who placed it.
   * `tellSigner`: whoever is named as the signer is told each time an invoice is signed in their name.
   */
  defaults: { clientSigns: boolean; seesChanges: boolean; everyone: boolean; tellSigner: boolean; allowances: Record<ChefEvent, boolean> }
  client: { clientSigns: boolean | null }
  locations: { id: string; seesChanges: boolean | null; everyone: boolean | null; tellSigner: boolean | null; allowances: Partial<Record<ChefEvent, boolean>> }[]
}

/** A location's own answers, as saved; null is the business's. */
export interface LocationAnswers {
  seesChanges: boolean | null
  everyone: boolean | null
  tellSigner: boolean | null
  allowances: Record<ChefEvent, boolean | null>
}

/** The value in force: the client's or location's own, else the business's. */
export const inForce = (own: boolean | null | undefined, business: boolean): boolean => own ?? business
