/** An order's invoice as the office reads it. */
export interface OfficeInvoice {
  number: string
  pdf: Blob
}

/** Where the open order's invoice is. The address is the PDF's, good while the order stays open. */
export type InvoiceState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; number: string; url: string }
