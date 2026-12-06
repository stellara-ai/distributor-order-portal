import { api } from '@/shared/api/client'
import { placeOf } from '@/shared/api/business'
import { saveCsv, saveFile, zipOf } from '@/shared/saveFile'
import * as z from 'zod'

import { type ExportHeadings, invoiceCsv, orderCsv, type OrderHeadings } from '@core/invoiceExport'
import { summarizeSentOrder } from '@core/ordering'
import { dayIn } from '@/shared/dates'
import type { Location, PastOrder } from '../model'
import { customerView } from '@/shared/customerView'

/**
 * A customer's export of the orders their screen shows at one location (up to 500): the orders as a
 * spreadsheet, their invoices as one, or the invoices' PDFs in a ZIP made on this device. The orders
 * are those already on screen; the invoices and PDFs are read with the person's own rights, so
 * row-level security gives only those of their own locations.
 */

export const CUSTOMER_EXPORT_LIMIT = 500

export type CustomerExportKind = 'orders' | 'sheet' | 'pdfs'

export interface CustomerExport {
  kind: CustomerExportKind
  orders: readonly PastOrder[]
  location: Location
  /** The file's name without its ending, for the orders or the invoices. */
  name: (what: 'orders' | 'invoices') => string
  words: { orders: OrderHeadings; invoices: ExportHeadings }
}

const orderIds = z.array(z.object({ id: z.string(), reference: z.string() }))
const invoiceRows = z.array(
  z.object({
    order_id: z.string(),
    number: z.string(),
    status: z.enum(['issued', 'void']),
    date: z.string(),
    total_cents: z.number(),
    pdf_path: z.string().nullable(),
    deliveries: z.array(z.object({ signed_at: z.string().nullable() })).catch([]),
  }),
)

interface Kept {
  reference: string
  number: string
  status: 'issued' | 'void'
  date: string
  totalCents: number
  signedAt?: string
  pdfPath: string | null
}

/** Read 100 orders at a time, so no request grows too long. */
const CHUNK = 100

async function invoicesOf(locationId: string, references: readonly string[]): Promise<Kept[]> {
  const kept: Kept[] = []
  for (let at = 0; at < references.length; at += CHUNK) {
    const ids = await api().from('orders').select('id, reference').eq('location_id', locationId).in('reference', references.slice(at, at + CHUNK))
    if (ids.error) throw new Error(`Reading the orders failed: ${ids.error.code}`)
    const byId = new Map(orderIds.parse(ids.data).map((row) => [row.id, row.reference]))
    if (byId.size === 0) continue
    const rows = await api().from('invoices').select('order_id, number, status, date, total_cents, pdf_path, deliveries (signed_at)').eq('location_id', locationId).in('order_id', [...byId.keys()])
    if (rows.error) throw new Error(`Reading the invoices failed: ${rows.error.code}`)
    for (const row of invoiceRows.parse(rows.data)) {
      const reference = byId.get(row.order_id)
      if (!reference) continue
      const signedAt = row.deliveries.find((delivery) => delivery.signed_at)?.signed_at ?? undefined
      kept.push({ reference, number: row.number, status: row.status, date: row.date, totalCents: row.total_cents, ...(signedAt ? { signedAt } : {}), pdfPath: row.pdf_path })
    }
  }
  const place = new Map(references.map((reference, at) => [reference, at]))
  return kept.sort((a, b) => (place.get(a.reference) ?? 0) - (place.get(b.reference) ?? 0) || a.number.localeCompare(b.number))
}

/** Makes and saves the file; gives how many rows or PDFs it holds (none: nothing saved). */
export async function exportForCustomer({ kind, orders, location, name, words }: CustomerExport): Promise<number> {
  const shown = orders.slice(0, CUSTOMER_EXPORT_LIMIT)
  if (shown.length === 0) return 0
  if (kind === 'orders') {
    const { business } = await placeOf(customerView() ? 'staff' : 'client')
    const invoiceNumbers = new Map((await invoicesOf(location.id, shown.map((order) => order.reference))).filter((invoice) => invoice.status === 'issued').map((invoice) => [invoice.reference, invoice.number]))
    const rows = shown.map((order) => {
      const summary = summarizeSentOrder(order)
      const invoiceNumber = invoiceNumbers.get(order.reference)
      return {
        reference: order.reference,
        sentDay: dayIn(order.sentAt, business.timeZone),
        deliveryDate: order.deliveryDate,
        client: location.clientName,
        location: location.name,
        status: order.status,
        ...(invoiceNumber ? { invoiceNumber } : {}),
        products: summary.productCount,
        totalCents: summary.total,
        unpriced: summary.unpricedCount,
        sentBy: order.placedBy.name,
      }
    })
    saveCsv(orderCsv(rows, words.orders), `${name('orders')}.csv`)
    return rows.length
  }
  const invoices = await invoicesOf(location.id, shown.map((order) => order.reference))
  const delivery = new Map(shown.map((order) => [order.reference, order.deliveryDate]))
  if (kind === 'sheet') {
    if (invoices.length === 0) return 0
    const rows = invoices.map((invoice) => ({ number: invoice.number, date: invoice.date, reference: invoice.reference, totalCents: invoice.totalCents, status: invoice.status, ...(invoice.signedAt ? { signedAt: invoice.signedAt } : {}), deliveryDate: delivery.get(invoice.reference) ?? '', client: location.clientName, location: location.name }))
    saveCsv(invoiceCsv(rows, words.invoices), `${name('invoices')}.csv`)
    return rows.length
  }
  const withPdf = invoices.filter((invoice): invoice is Kept & { pdfPath: string } => invoice.pdfPath !== null)
  if (withPdf.length === 0) return 0
  const zip = await zipOf(
    withPdf.map((invoice) => ({
      name: `${invoice.number}${invoice.status === 'void' ? '-void' : ''}.pdf`,
      read: async () => {
        const kept = await api().storage.from('invoices').download(invoice.pdfPath)
        if (kept.error) throw new Error(`Reading invoice ${invoice.number} failed`)
        return kept.data
      },
    })),
  )
  saveFile(zip, `${name('invoices')}.zip`)
  return withPdf.length
}
