import type { Cents, Thousandths } from '@core/money'
import type { LineTarget } from '@core/officeLines'
import type { LineEdit } from '@core/orderChanges'

import type { Catalog } from '@/shared/catalogTypes'

export type { LineTarget }

export interface OfficeLineEdit extends LineEdit {
  target: LineTarget
  /** For a product priced here: also save the price as the client's, for later orders. */
  savePriceForClient?: boolean
}

/** A product the office adds to an order: from the catalog, or written in. */
export interface OfficeNewLine {
  product: { kind: 'catalog'; productId: string } | { kind: 'new'; name: string }
  quantity: Thousandths
  /** Only where the product has no price: a new one, or one the business has not priced. */
  unitPrice?: Cents
  /** For a product of the catalog priced here: also save the price as the client's, for later orders. */
  savePriceForClient?: boolean
  /** The line it is sent instead of. */
  substitutes?: LineTarget
}

/** How a change to a line ended. `stale`: the order changed since the office opened it. */
export type LineSaved = 'saved' | 'stale' | 'offline' | 'notAllowed' | 'failed'

/** What changing an order's lines needs from the screen it is on. */
export interface LineEditing {
  /** The client's catalog; undefined until it is asked for and arrives. */
  catalog: Catalog | undefined
  catalogFailed: boolean
  /** The person may change orders' lines and prices. */
  allowed: boolean
  /** A change is on its way. */
  saving: boolean
  /** Asks for the catalog. */
  wantCatalog: () => void
  retryCatalog: () => void
  edit: (revision: number, edit: OfficeLineEdit) => Promise<LineSaved>
  add: (revision: number, line: OfficeNewLine) => Promise<LineSaved>
}
