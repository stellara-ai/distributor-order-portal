/** A printer the business sends invoices to, by email. */
export interface Printer {
  id: string
  name: string
  /** Where invoices go by themselves, and first in the list. */
  isDefault: boolean
}

/** What became of sending to a printer. `sent`: its email was accepted; nothing says whether paper came out. */
export type PrintState = 'sending' | 'sent' | 'offline' | 'failed'

/** An invoice that did not print by itself: its email was not accepted. */
export interface PrintProblem {
  reference: string
  number: string
}
