import type { InvoiceFile } from '@core/order'

/** Where an order's invoice is, for `InvoiceLink`. */
export type InvoiceLinkState = { kind: 'coming' } | { kind: 'loading'; number: string } | { kind: 'failed'; number: string } | { kind: 'ready'; number: string; url: string }

/** From the order's invoice and its link, as far as it was read. Undefined when it has none. */
export function invoiceLinkState(invoice: 'coming' | InvoiceFile | undefined, url: string | undefined, failed: boolean): InvoiceLinkState | undefined {
  if (!invoice) return undefined
  if (invoice === 'coming') return { kind: 'coming' }
  if (url) return { kind: 'ready', number: invoice.number, url }
  return { kind: failed ? 'failed' : 'loading', number: invoice.number }
}
