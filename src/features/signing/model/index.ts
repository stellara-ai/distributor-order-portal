import type { Thousandths, Cents } from '@core/money'
import type { InvoiceFile } from '@core/order'
import type { IsoDate } from '@core/ordering'
import type { LineProblem, MaySign, Outcome, SigningRules } from '@core/signing'

import type { LocalizedText } from '@/shared/orderTypes'

/** Who holds the device: the business's own people, or the client. */
export type SigningRole = 'staff' | 'client'

export interface SignableLine {
  id: string
  name: LocalizedText
  unit: LocalizedText
  quantity: Thousandths
}

/** An issued invoice, as the person about to sign it sees it. */
export interface SignableInvoice {
  reference: string
  locationId: string
  locationName: string
  number: string
  total: Cents
  deliveryDate: IsoDate
  /** Its delivery day has not come: not delivered yet is the likely answer. */
  beforeDay: boolean
  lines: SignableLine[]
  /** Its PDF, to read before signing. */
  file: 'coming' | InvoiceFile
  /** The person signed in, on the client's own device: who signs unless they choose another. */
  self?: string
  /** The people allowed to sign at this location. */
  signers: { id: string; name: string }[]
  may: MaySign
  /** Signed before it was delivered: what arrived can be recorded under it. */
  early?: { signerName: string; signedAt: string }
  /** How this location signs: what is asked first, and how items are checked. */
  rules: SigningRules
}

export interface DeliveryRecord {
  reference: string
  locationId: string
  /** The same for every try at one save, so it is recorded once. */
  submitKey: string
  outcome: Outcome
  checkMode?: 'skipped' | 'one_by_one' | 'select_all'
  /** A name typed in may come with an email, so that person is told it was signed in their name. */
  signer?: { contactId: string } | { name: string; email?: string }
  /** PNG, as base64. */
  signature?: string
  /** JPG, as base64. */
  photo?: string
  useEarly: boolean
  signedAt: string
  /** One of the location's own reasons. */
  reason?: string
  /** Anything else to say; printed on the signed copy. */
  comment?: string
  items: LineProblem[]
}

/** Why it was not recorded. `closed`: it was signed or changed meanwhile. */
export type SigningProblem = 'offline' | 'closed' | 'notAllowed' | 'failed'

export class SigningError extends Error {
  constructor(readonly problem: SigningProblem) {
    super(`Signing failed: ${problem}`)
    this.name = 'SigningError'
  }
}
