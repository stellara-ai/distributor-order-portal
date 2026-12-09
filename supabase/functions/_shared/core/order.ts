import type { CancelRequest } from './cancelRequest.ts'
import type { ChefChange } from './chefChanges.ts'
import type { Cents, Thousandths } from './money.ts'
import type { DeliveryTime } from './delivery.ts'
import type { MovedByOffice } from './deliveryMove.ts'
import type { IsoDate } from './ordering.ts'
import type { AddedByOffice, LineChange } from './orderChanges.ts'
import type { OrderStatus } from './orderStatus.ts'
import type { LineProblemKind, Outcome } from './signing.ts'

// The order as both the chef's screens and the office's screens read it.

/** Text the business enters in both languages: product, unit and category names. */
export interface LocalizedText {
  en: string
  es: string
}

export interface Location {
  id: string
  name: string
  clientName: string
}

export interface PastOrderLine {
  productId: string
  name: LocalizedText
  unit: LocalizedText
  unitPrice: Cents | null
  quantity: Thousandths
  /** Set when the office changed the quantity or removed the line. */
  change?: LineChange
  /** Set when the office added the line. */
  added?: AddedByOffice
}

/**
 * Something asked for that is not in the catalog: a note to the office. The chef
 * never prices it; the office may, for that order only. The office may also add one,
 * as a product that is not in the catalog.
 */
export interface OfficeRequest {
  id: string
  text: string
  quantity: Thousandths
  unitPrice?: Cents | null
  change?: LineChange
  added?: AddedByOffice
}

/** Who sent an order: a user of the client, with what the office needs to reach them. */
export interface OrderPerson {
  name: string
  email: string
  /** Optional; the office enters it when it invites the person. */
  phone?: string
}

export interface PastOrder {
  reference: string
  locationId: string
  placedBy: OrderPerson
  /** When it was sent, as an ISO timestamp. */
  sentAt: string
  deliveryDate: IsoDate
  /** Set when the office moved it to this day: the day the chef asked for is kept here. */
  moved?: MovedByOffice
  /** The time the chef asked for. Absent means any time that day. */
  deliveryTime?: DeliveryTime
  status: OrderStatus
  /** Goes up with every change to the order, by the chef or the office. A change or a confirmation names the one it was made from. */
  revision: number
  /** Set when a chef changed the order after sending it. */
  chefChange?: ChefChange<PastOrderLine, OfficeRequest>
  /** Set when a chef asked the office to cancel it. */
  cancelRequest?: CancelRequest
  /** Why the business canceled it itself; absent when the customer asked, or it is not canceled. */
  cancelReason?: string
  /** When the office confirmed it, as an ISO timestamp: it can be taken back for a while after. */
  confirmedAt?: string
  /** Until when that can be taken back: the business's wait before invoicing, kept when it was confirmed. At once when there is no wait. */
  undoUntil?: string
  /** When it was delivered, as an ISO timestamp: marked by the driver or the office, or the invoice signed. Only on a delivered order. */
  deliveredAt?: string
  lines: PastOrderLine[]
  requests: OfficeRequest[]
  note: string
  /** Its invoice signed, the earliest first. Read only by the screens. */
  signed?: SignedRecord[]
  /** The chef may sign its invoice now. */
  maySign?: boolean
  /** Its invoice, once the office invoiced it: `coming` until its PDF is kept. Read only by the screens. */
  invoice?: 'coming' | InvoiceFile
  /** Sent back to be invoiced, its invoice voided or to be revised: until Invoice issues it again. */
  correcting?: InvoiceCorrection
  /** Its invoice was voided at some point: the office's lists say so, for good. */
  invoiceVoided?: boolean
  /** Sent on its own by a favorite, at the time someone set; who set it is who placed it. */
  scheduled?: { favorite: string; setBy: string }
}

/** How an issued invoice is corrected: voided now and replaced at reissue, or revised under its number at reissue. */
export type CorrectionMethod = 'void_and_replace' | 'revise'
export const correctionMethods = ['void_and_replace', 'revise'] as const satisfies readonly CorrectionMethod[]

/** An invoiced order opened again to correct its invoice. */
export interface InvoiceCorrection {
  invoiceId: string
  /** The number being corrected: voided already, or to be revised. */
  number: string
  method: CorrectionMethod
  reason: string
}

/** An issued invoice's PDF: the copy with the latest signature, or as it was issued. */
export interface InvoiceFile {
  number: string
  /** In the private invoices bucket. */
  path: string
}

/** What was recorded when an invoice was signed. */
export interface SignedRecord {
  outcome: Outcome
  /** None on paper. */
  signerName?: string
  signedAt: string
  signaturePath?: string
  /** On the client's own device; otherwise on the business's, handed over. */
  byClient: boolean
  /** The location's own reason picked, signing. */
  reason?: string
  /** What the person signing added. */
  comment?: string
  /** The lines that did not arrive whole, or were left unticked. */
  problems: { description: string; problem: LineProblemKind; delivered: Thousandths; invoiced: Thousandths; reason: string }[]
}
