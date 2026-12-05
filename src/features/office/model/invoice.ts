/** An order's invoice as the office reads it. */
export interface OfficeInvoice {
  number: string
  pdf: Blob
  /** Where it is kept, in the private invoices bucket; none for one drawn here. */
  path?: string
}

/**
 * Where the open order's invoice is: still being made (just invoiced), made and being read, could
 * not be read, or ready. `url` is the PDF on this device, to print; `open` is the one to open,
 * under the name it is kept by.
 */
export type InvoiceState =
  | { kind: 'making' }
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; number: string; url: string; open: string }
