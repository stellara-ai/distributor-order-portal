/** An issued invoice as the database holds it, and the document drawn from it: names, addresses and amounts as issued. */

import * as z from 'zod'

import type { InvoiceDocument } from './invoicePdf.ts'
import { readInvoiceOptions } from './invoiceOptions.ts'

export const invoiceColumns =
  'id, location_id, revision, number, status, invoice_void_reasons (reason), replaces, date, ship_date, bill_to, ship_to, invoice_items (position, item_code, description, unit, quantity, unit_price_cents), orders!inner (reference)'

const party = z.object({ name: z.string(), address: z.array(z.string()) })
export const invoiceRow = z.object({
  id: z.string(),
  location_id: z.string(),
  revision: z.number(),
  number: z.string(),
  status: z.enum(['issued', 'void']).catch('issued'),
  /** Why the office voided it: its staff read it, a customer reads none (owner, 2026-12-12). */
  invoice_void_reasons: z.object({ reason: z.string() }).nullable().optional().catch(null),
  replaces: z.string().nullable().catch(null),
  date: z.string(),
  ship_date: z.string().nullable(),
  bill_to: party,
  ship_to: party,
  invoice_items: z.array(
    z.object({ position: z.number(), item_code: z.string(), description: z.string(), unit: z.string(), quantity: z.number(), unit_price_cents: z.number() }),
  ),
})

/**
 * `options` is the business's setting as stored; anything wrong in it falls back to the defaults.
 * `replaces` is the number of the invoice it replaces, read apart (`row.replaces` holds its id).
 */
export function invoiceDocument(row: z.infer<typeof invoiceRow>, business: InvoiceDocument['business'], options: unknown, replaces?: string): InvoiceDocument {
  return {
    options: readInvoiceOptions(options),
    business,
    number: row.number,
    revision: row.revision,
    date: row.date,
    ...(row.ship_date ? { shipDate: row.ship_date } : {}),
    billTo: row.bill_to,
    shipTo: row.ship_to,
    ...(replaces ? { replaces } : {}),
    ...(row.status === 'void' ? { voided: { reason: row.invoice_void_reasons?.reason ?? '' } } : {}),
    lines: [...row.invoice_items]
      .sort((a, b) => a.position - b.position)
      .map(({ item_code: itemCode, description, unit, quantity, unit_price_cents: unitPrice }) => ({ itemCode, description, unit, quantity, unitPrice })),
  }
}
