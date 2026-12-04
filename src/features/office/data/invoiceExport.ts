import { api } from '@/shared/api/client'
import { placeOf } from '@/shared/api/business'
import * as z from 'zod'

import { type ExportedInvoice, type ExportedOrder, exportName, type ExportHeadings, invoiceCsv, orderCsv, type OrderHeadings, viewExportName } from '@core/invoiceExport'
import { summarizeSentOrder, type IsoDate } from '@core/ordering'
import { daysOf } from '@core/orderSearch'
import { dayIn } from '@/shared/dates'
import type { OfficeOrder } from '../model'
import type { ExportTarget } from '../model/exports'
import { searchArgs } from './searchArgs'

/**
 * The office's exports of the orders a view shows (up to 500): their invoices as a spreadsheet or
 * their PDFs in one ZIP made on this device, or the orders themselves as a spreadsheet. Everything
 * is read with the person's own rights, as the screens read, so row-level security decides what
 * any of it can hold; the file is handed to the browser to save.
 */

/** As many orders as one export takes. */
export const EXPORT_LIMIT = 500

const found = z.array(z.object({ reference: z.string() }))
const orderRows = z.array(z.object({ id: z.string(), reference: z.string(), delivery_date: z.string(), locations: z.object({ name: z.string(), clients: z.object({ name: z.string() }) }) }))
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

interface Kept extends ExportedInvoice {
  pdfPath: string | null
}

/** The orders' references, in the view's order: found by the search, or those the view shows. */
async function referencesOf(target: ExportTarget, today: IsoDate, business: string): Promise<string[]> {
  if (!('search' in target)) return target.references.slice(0, EXPORT_LIMIT)
  const answer = await api().rpc('search_orders', searchArgs(business, target.search, today, EXPORT_LIMIT, 0))
  if (answer.error) throw new Error(`Searching the orders failed: ${answer.error.code}`)
  return found.parse(answer.data).map((row) => row.reference)
}

/** The file's name: by its days for a search, by its view otherwise. */
function nameOf(target: ExportTarget, today: IsoDate, what: 'invoices' | 'orders'): string {
  if (!('search' in target)) return viewExportName(target.view, today, what)
  const days = daysOf(target.search, today)
  return exportName(days.from, days.to, today, what)
}

async function invoicesOf(target: ExportTarget, today: IsoDate): Promise<Kept[]> {
  const { business } = await placeOf('admin')
  const references = await referencesOf(target, today, business.id)
  if (references.length === 0) return []
  const orders = await api().from('orders').select('id, reference, delivery_date, locations (name, clients (name))').eq('business_id', business.id).in('reference', references)
  if (orders.error) throw new Error(`Reading the orders failed: ${orders.error.code}`)
  const byId = new Map(orderRows.parse(orders.data).map((order) => [order.id, order]))
  const invoices = await api().from('invoices').select('order_id, number, status, date, total_cents, pdf_path, deliveries (signed_at)').eq('business_id', business.id).in('order_id', [...byId.keys()])
  if (invoices.error) throw new Error(`Reading the invoices failed: ${invoices.error.code}`)
  const place = new Map(references.map((reference, at) => [reference, at]))
  return invoiceRows
    .parse(invoices.data)
    .flatMap((row) => {
      const order = byId.get(row.order_id)
      if (!order) return []
      const signedAt = row.deliveries.find((delivery) => delivery.signed_at)?.signed_at ?? undefined
      return [{ number: row.number, date: row.date, deliveryDate: order.delivery_date, client: order.locations.clients.name, location: order.locations.name, reference: order.reference, totalCents: row.total_cents, status: row.status, ...(signedAt ? { signedAt } : {}), pdfPath: row.pdf_path }]
    })
    .sort((a, b) => (place.get(a.reference) ?? 0) - (place.get(b.reference) ?? 0) || a.number.localeCompare(b.number))
}

function save(blob: Blob, name: string) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

/** Saves the spreadsheet; gives how many invoices it holds (none: nothing is saved). */
export async function exportInvoiceSheet(target: ExportTarget, today: IsoDate, words: ExportHeadings): Promise<number> {
  const invoices = await invoicesOf(target, today)
  if (invoices.length === 0) return 0
  save(new Blob([invoiceCsv(invoices, words)], { type: 'text/csv;charset=utf-8' }), `${nameOf(target, today, 'invoices')}.csv`)
  return invoices.length
}

/** Whole orders read 100 at a time, so no request grows too long; in the order asked. */
const CHUNK = 100

/**
 * Saves the orders spreadsheet, one row per order with the totals the screens show; gives how many
 * it holds. `read` reads whole orders by reference, as the office's screens do.
 */
export async function exportOrderSheet(target: ExportTarget, today: IsoDate, words: OrderHeadings, read: (references: string[]) => Promise<OfficeOrder[]>): Promise<number> {
  const { business } = await placeOf('admin')
  const references = await referencesOf(target, today, business.id)
  if (references.length === 0) return 0
  const orders: OfficeOrder[] = []
  for (let at = 0; at < references.length; at += CHUNK) orders.push(...(await read(references.slice(at, at + CHUNK))))
  const byReference = new Map(orders.map((order) => [order.reference, order]))
  const rows = references.flatMap((reference): ExportedOrder[] => {
    const order = byReference.get(reference)
    if (!order) return []
    const summary = summarizeSentOrder(order)
    return [
      {
        reference,
        sentDay: dayIn(order.sentAt, business.timeZone),
        deliveryDate: order.deliveryDate,
        client: order.location.clientName,
        location: order.location.name,
        status: order.status,
        ...(order.invoiceNumber ? { invoiceNumber: order.invoiceNumber } : {}),
        products: summary.productCount,
        totalCents: summary.total,
        unpriced: summary.unpricedCount,
        sentBy: order.placedBy.name,
      },
    ]
  })
  if (rows.length === 0) return 0
  save(new Blob([orderCsv(rows, words)], { type: 'text/csv;charset=utf-8' }), `${nameOf(target, today, 'orders')}.csv`)
  return rows.length
}

/** Saves the PDFs in one ZIP, each named by its invoice number; gives how many it holds. */
export async function exportInvoicePdfs(target: ExportTarget, today: IsoDate): Promise<number> {
  const invoices = (await invoicesOf(target, today)).filter((invoice): invoice is Kept & { pdfPath: string } => invoice.pdfPath !== null)
  if (invoices.length === 0) return 0
  // Loaded only when someone exports: most visits never need it.
  const { BlobReader, BlobWriter, ZipWriter, configure } = await import('@zip.js/zip.js')
  // The app's security policy allows no worker made from a blob: compress on this thread.
  configure({ useWebWorkers: false })
  const zip = new ZipWriter(new BlobWriter('application/zip'))
  const names = new Set<string>()
  for (const invoice of invoices) {
    const kept = await api().storage.from('invoices').download(invoice.pdfPath)
    if (kept.error) throw new Error(`Reading invoice ${invoice.number} failed`)
    let name = `${invoice.number}${invoice.status === 'void' ? '-void' : ''}.pdf`
    for (let copy = 2; names.has(name); copy += 1) name = `${invoice.number}-${copy}.pdf`
    names.add(name)
    await zip.add(name, new BlobReader(kept.data))
  }
  save(await zip.close(), `${nameOf(target, today, 'invoices')}.zip`)
  return invoices.length
}
