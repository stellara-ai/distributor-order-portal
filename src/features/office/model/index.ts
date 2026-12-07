import type { KeptActionReasons } from '@core/actionReasons'
import type { CorrectionMethod } from '@core/order'
import type { Permission } from '@core/permissions'
import type { ContactDetails } from '@core/contacts'
import type { IsoDate, Weekday } from '@core/ordering'

import type { BusinessBrand } from '@/shared/brand'
import type { Person } from '@/shared/person'
import type { Location, PastOrder } from '@/shared/orderTypes'
import type { InvoicePayment } from './payments'

/** A location as the office sees it: with its ordering contact's phone and email, used when the person who sent an order has none. */
export interface OfficeLocation extends Location, ContactDetails {}

/** An order as the office sees it: with the location and client it came from. */
export interface OfficeOrder extends PastOrder {
  location: OfficeLocation
  /** Its invoice has been issued. A confirmed order waits for it a few minutes at most. */
  invoiced: boolean
  /** The number of its issued invoice; none until one is issued, or while it is being corrected. */
  invoiceNumber?: string
  /** Where its issued invoice stands with money: paid, partly paid or owed, and by when. */
  payment?: InvoicePayment
  /** Issued here and not delivered: its invoice can be signed. */
  signable?: boolean
  /** Someone signed whose name was not known there before. */
  newSigner?: boolean
  /** That new name gave no email, so they cannot be told it was signed in their name. */
  newSignerUntold?: boolean
  /**
   * It was signed with a reason the business said needs a look: open until someone in the office
   * marks it handled, then who did and when.
   */
  look?: { handledBy?: string; handledAt?: string }
}

/** What the office screens need about the signed-in business. */
export interface OfficeSession {
  brand?: BusinessBrand
  person: Person
  /** Today in the business's time zone. */
  today: IsoDate
  /** The business's time zone, which its days are counted in. */
  timeZone: string
  /** The days of the week the business delivers. */
  deliveryWeekdays: Weekday[]
  /** What the person may do here; the screens show only that, and the server checks again. */
  permissions: Permission[]
  /** How the business corrects an issued invoice: one way, or asked each time. */
  correctionMethod: CorrectionMethod | 'ask'
  /** Its own reasons to cancel and to void or revise, and whether Other needs words; what it has not set is the app's. */
  actionReasons: KeptActionReasons
}

/** A reason chosen in a sheet: one of the list, or Other with its own words, which may be none. */
export interface ReasonPick {
  reason: string
  other: boolean
}
