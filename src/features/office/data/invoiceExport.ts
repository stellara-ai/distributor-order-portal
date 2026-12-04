import { api } from '@/shared/api/client'
import { placeOf } from '@/shared/api/business'
import * as z from 'zod'

import { type ExportedInvoice, exportName, type ExportHeadings, invoiceCsv } from '@core/invoiceExport'
import type { IsoDate } from '@core/ordering'
import { daysOf, literal, type OrderSearch } from '@core/orderSearch'

/**
 * The office's export of the invoices of the orders a search found (up to 500 orders): a
 * spreadsheet, or their PDFs in one ZIP made on this device. Read with the person's own rights,
 * as the screens read; the file is handed to the browser to save.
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

async function invoicesOf(search: OrderSearch, today: IsoDate): Promise<Kept[]> {
  const { business } = await placeOf('admin')
  const days = daysOf(search, today)
  const answer = await api().rpc('search_orders', {
    p_business: business.id,
    p_words: search.words ? literal(search.words) : null,
    p_from: days.from ?? null,
    p_to: days.to ?? null,
    p_statuses: search.statuses.length > 0 ? search.statuses : null,
    p_client: search.clientId ?? null,
    p_location: search.locationId ?? null,
    p_route: search.routeId ?? null,
    p_sort: search.sort,
    p_descending: search.descending,
    p_limit: EXPORT_LIMIT,
    p_offset: 0,
    p_date_of: search.dateOf ?? 'delivery',
    p_order: search.orderNumber ?? null,
    p_invoice: search.invoiceNumber ?? null,
  })
  if (answer.error) throw new Error(`Searching the orders failed: ${answer.error.code}`)
  const references = found.parse(answer.data).map((row) => row.reference)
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
export async function exportInvoiceSheet(search: OrderSearch, today: IsoDate, words: ExportHeadings): Promise<number> {
  const invoices = await invoicesOf(search, today)
  if (invoices.length === 0) return 0
  const days = daysOf(search, today)
  save(new Blob([invoiceCsv(invoices, words)], { type: 'text/csv;charset=utf-8' }), `${exportName(days.from, days.to, today)}.csv`)
  return invoices.length
}

/** Saves the PDFs in one ZIP, each named by its invoice number; gives how many it holds. */
export async function exportInvoicePdfs(search: OrderSearch, today: IsoDate): Promise<number> {
  const invoices = (await invoicesOf(search, today)).filter((invoice): invoice is Kept & { pdfPath: string } => invoice.pdfPath !== null)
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
  const days = daysOf(search, today)
  save(await zip.close(), `${exportName(days.from, days.to, today)}.zip`)
  return invoices.length
}
