/**
 * A client's and its locations' own settings as screens and agents read them: each beside the
 * business's, and null where the client or location uses the business's. Pure, no I/O.
 */
import type { CustomerFeatures } from './customerFeatures.ts'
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
  defaults: { clientSigns: boolean; signing: SigningRules; payments: ClientPayments; features: CustomerFeatures }
  /** `signing`: the client's own answers on how invoices are signed; one left out is the business's. `payments`: the same for its payment settings; `features`, for what its people may use. */
  client: { clientSigns: boolean | null; signing: SigningChoices; payments: Partial<ClientPayments>; features: Partial<CustomerFeatures> }
  /** `signing`: the location's own; one left out is its client's. */
  locations: { id: string; signing: SigningChoices }[]
}

/** The value in force: the client's or location's own, else the business's. */
export const inForce = (own: boolean | null | undefined, business: boolean): boolean => own ?? business
