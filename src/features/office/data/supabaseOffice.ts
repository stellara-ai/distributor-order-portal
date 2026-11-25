import type { InvoiceLine } from '@core/invoicePdf'
import { readInvoiceOptions } from '@core/invoiceOptions'
import * as z from 'zod'

import { placeOf } from '@/shared/api/business'
import { allRows, createCatalogReader } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import { orderColumns, orderFrom, orderRow } from '@core/orderRows'
import { dayIn } from '@/shared/dates'
import type { OfficeInvoice } from '../model/invoice'
import type { OfficeOrder } from '../model'
import type { OfficeSource } from './source'

const locationColumns = 'locations (id, name, clients (name), location_contacts (role, email, phone, active))'
const contact = z.object({ role: z.string(), email: z.string().nullable(), phone: z.string().nullable(), active: z.boolean() })
const officeRows = z.array(
  orderRow.extend({ locations: z.object({ id: z.string(), name: z.string(), clients: z.object({ name: z.string() }), location_contacts: z.array(contact) }) }),
)

const party = z.object({ name: z.string(), address: z.array(z.string()) })
const invoiceRow = z.object({
  number: z.string(),
  date: z.string(),
  ship_date: z.string().nullable(),
  bill_to: party,
  ship_to: party,
  invoice_items: z.array(
    z.object({ position: z.number(), item_code: z.string(), description: z.string(), unit: z.string(), quantity: z.number(), unit_price_cents: z.number() }),
  ),
})

/** Changing and confirming arrive with the use cases (step 3); this branch is not merged before them. */
async function notOnTheServer(): Promise<never> {
  throw new Error('The server does not take the office’s changes yet.')
}

function officeOrder({ locations, ...row }: z.infer<typeof officeRows>[number]): OfficeOrder {
  const reach = locations.location_contacts.find(({ role, active }) => active && role === 'orders')
  return {
    ...orderFrom(row),
    location: {
      id: locations.id,
      name: locations.name,
      clientName: locations.clients.name,
      ...(reach?.phone ? { phone: reach.phone } : {}),
      ...(reach?.email ? { email: reach.email } : {}),
    },
  }
}

/** The office's screens on the business's own data, read as the signed-in person. */
export function createSupabaseOffice(): OfficeSource {
  return {
    key: 'supabase',
    async getSession() {
      const { business, person } = await placeOf('admin')
      return { person, brand: business.brand, today: dayIn(new Date(), business.timeZone), timeZone: business.timeZone, deliveryWeekdays: business.deliveryWeekdays }
    },
    async listOrders() {
      const { business } = await placeOf('admin')
      const rows = await allRows('the orders', (from, to) =>
        api()
          .from('orders')
          .select(`${orderColumns}, ${locationColumns}`)
          .eq('business_id', business.id)
          .order('sent_at', { ascending: false })
          .order('id')
          .range(from, to),
      )
      return officeRows.parse(rows).map(officeOrder)
    },
    getCatalog: createCatalogReader(),
    getDeliveryTimes: async () => (await placeOf('admin')).business.deliveryTimes,
    async getInvoice(reference): Promise<OfficeInvoice> {
      const { business } = await placeOf('admin')
      const [invoice, settings] = await Promise.all([
        api()
          .from('invoices')
          .select('number, date, ship_date, bill_to, ship_to, invoice_items (position, item_code, description, unit, quantity, unit_price_cents), orders!inner (reference)')
          .eq('business_id', business.id)
          .eq('orders.reference', reference)
          .eq('status', 'issued')
          .single(),
        api().from('business_settings').select('invoice_options').eq('business_id', business.id).single(),
      ])
      if (invoice.error) throw new Error(`Reading the invoice failed: ${invoice.error.code}`)
      if (settings.error) throw new Error(`Reading the invoice settings failed: ${settings.error.code}`)
      const { number, date, ship_date: shipDate, bill_to: billTo, ship_to: shipTo, invoice_items: items } = invoiceRow.parse(invoice.data)
      const lines = [...items]
        .sort((a, b) => a.position - b.position)
        .map(
          ({ item_code: itemCode, description, unit, quantity, unit_price_cents: unitPrice }): InvoiceLine => ({ itemCode, description, unit, quantity, unitPrice }),
        )
      // Read only when an invoice is asked for: the PDF library is large.
      const { drawInvoice } = await import('@core/invoicePdf')
      const pdf = await drawInvoice({
        options: readInvoiceOptions(settings.data.invoice_options),
        business: {
          name: business.name,
          address: business.address,
          email: business.email,
          phone: business.phone,
          ...(business.brand.primary ? { primaryColor: business.brand.primary } : {}),
          ...(business.brand.onPrimary ? { onPrimaryColor: business.brand.onPrimary } : {}),
        },
        number,
        date,
        ...(shipDate ? { shipDate } : {}),
        billTo,
        shipTo,
        lines,
      })
      return { number, pdf: new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }) }
    },
    confirmOrder: notOnTheServer,
    undoConfirm: notOnTheServer,
    editLine: notOnTheServer,
    addLine: notOnTheServer,
    answerCancel: notOnTheServer,
    moveDelivery: notOnTheServer,
    saveDeliveryTimes: notOnTheServer,
  }
}
