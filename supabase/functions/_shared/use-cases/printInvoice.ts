/**
 * The office sends an issued invoice to one of the business's printers, by email. The PDF is
 * drawn here from the invoice as issued, never taken from the screen. One press sends once:
 * the same key again gives what became of it, and tries again only after a failure.
 * Sent means the email was accepted; nothing tells us whether paper came out.
 */

import { invoiceFileName } from '../core/invoiceFileName.ts'
import type { InvoiceDocument } from '../core/invoicePdf.ts'
import { printInput, RefusedError } from '../core/orderInput.ts'
import type { EmailSender } from '../adapters/emailSender.ts'
import { parsed } from './chefOrders.ts'

export interface PrintableInvoice {
  id: string
  /** Whose invoice it is: it goes out with that business's own email settings. */
  businessId: string
  locationId: string
  revision: number
  document: InvoiceDocument
}

export interface PrintStore {
  /** Throws a refusal when the person is in no office. Undefined when the order has no issued invoice. */
  invoice(reference: string): Promise<PrintableInvoice | undefined>
  /** Where the printer receives its email; undefined when the business has no such printer in use. */
  printer(printerId: string): Promise<string | undefined>
  /** Records the job. `started`: send it now. */
  start(invoice: PrintableInvoice, printerId: string, submitKey: string): Promise<'started' | 'sending' | 'sent'>
  finish(submitKey: string, problem?: string): Promise<void>
  /** Keeps the PDF privately and gives a link to it that soon ends. */
  link(invoice: PrintableInvoice, fileName: string, pdf: Uint8Array): Promise<string>
}

interface Tools {
  store: PrintStore
  /** The email sender of one business: its own settings, else the project's. */
  emailFor: (businessId: string) => Promise<EmailSender>
  draw: (document: InvoiceDocument) => Promise<Uint8Array>
}

export async function printInvoice({ store, emailFor, draw }: Tools, input: unknown): Promise<{ status: 'sending' | 'sent' }> {
  const { reference, printerId, submitKey } = parsed(printInput, input)
  const invoice = await store.invoice(reference)
  const to = invoice && (await store.printer(printerId))
  if (!invoice || !to) throw new RefusedError('not_allowed')
  const state = await store.start(invoice, printerId, submitKey)
  if (state !== 'started') return { status: state }
  const fileName = invoiceFileName(invoice.document)
  try {
    const url = await store.link(invoice, fileName, await draw(invoice.document))
    await (await emailFor(invoice.businessId)).sendDocument(to, { subject: invoice.document.number, fileName, url })
  } catch (error) {
    await store.finish(submitKey, error instanceof Error ? error.message : 'unknown')
    throw error
  }
  await store.finish(submitKey)
  return { status: 'sent' }
}
