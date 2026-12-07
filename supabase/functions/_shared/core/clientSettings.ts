/**
 * A client's and its locations' own settings as screens and agents read them: each beside the
 * business's, and null where the client or location uses the business's. Pure, no I/O.
 */
import type { ChefEvent } from './notifications.ts'
import type { statementGroupings, Terms } from './payments.ts'
import type { SigningChoices, SigningRules } from './signing.ts'

/** A client's payment settings (payments-spec.md, section 7): its terms, how its statements are grouped, receipts, and whether its people see what is paid. */
export interface ClientPayments {
  terms: Terms
  grouping: (typeof statementGroupings)[number]
  receipts: boolean
  customersSee: boolean
}

export interface ClientSettings {
  /**
   * `everyone`: every person at a location is told of its orders, not only the one who placed it.
   * `tellSigner`: whoever is named as the signer is told each time an invoice is signed in their name.
   */
  defaults: { clientSigns: boolean; seesChanges: boolean; everyone: boolean; tellSigner: boolean; allowances: Record<ChefEvent, boolean>; signing: SigningRules; payments: ClientPayments }
  /** `signing`: the client's own answers on how invoices are signed; one left out is the business's. `payments`: the same for its payment settings. */
  client: { clientSigns: boolean | null; signing: SigningChoices; payments: Partial<ClientPayments> }
  /** `signing`: the location's own; one left out is its client's. */
  locations: { id: string; seesChanges: boolean | null; everyone: boolean | null; tellSigner: boolean | null; allowances: Partial<Record<ChefEvent, boolean>>; signing: SigningChoices }[]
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
