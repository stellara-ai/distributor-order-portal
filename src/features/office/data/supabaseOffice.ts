import { StaleOrderError } from '@core/chefChanges'
import { deliverySetting } from '@core/deliverySetting'
import type { InvoiceLine } from '@core/invoicePdf'
import { readInvoiceOptions } from '@core/invoiceOptions'
import { RefusedError } from '@core/orderInput'
import * as z from 'zod'

import { placeOf } from '@/shared/api/business'
import { allRows, createCatalogReader } from '@/shared/api/catalog'
import { api } from '@/shared/api/client'
import { callUseCase } from '@/shared/api/useCase'
import { orderColumns, orderFrom, orderRow } from '@core/orderRows'
import { UndoExpiredError } from '@core/orderStatus'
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

const changedOrder = z.object({ reference: z.string() })

/** The server's refusals that the screens tell apart: the order is not as they show it, or it is too late to undo. */
function asTheScreensKnow(error: unknown): unknown {
  if (!(error instanceof RefusedError)) return error
  if (error.refusal === 'stale' || error.refusal === 'closed' || error.refusal === 'invoiced') return new StaleOrderError()
  return error.refusal === 'undo_expired' ? new UndoExpiredError() : error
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
  async function orders(reference?: string): Promise<OfficeOrder[]> {
    const { business } = await placeOf('admin')
    const rows = await allRows('the orders', (from, to) => {
      const wanted = api().from('orders').select(`${orderColumns}, ${locationColumns}`).eq('business_id', business.id)
      return (reference === undefined ? wanted : wanted.eq('reference', reference)).order('sent_at', { ascending: false }).order('id').range(from, to)
    })
    return officeRows.parse(rows).map(officeOrder)
  }

  /** The server saves it; the order is then read as any other. */
  async function saved(action: string, input: unknown): Promise<OfficeOrder> {
    try {
      const { reference } = changedOrder.parse(await callUseCase('orders', action, input))
      const [order] = await orders(reference)
      if (!order) throw new Error(`Order ${reference} cannot be read after it was saved.`)
      return order
    } catch (error) {
      throw asTheScreensKnow(error)
    }
  }

  return {
    key: 'supabase',
    async getSession() {
      const { business, person } = await placeOf('admin')
      return { person, brand: business.brand, today: dayIn(new Date(), business.timeZone), timeZone: business.timeZone, deliveryWeekdays: business.deliveryWeekdays }
    },
    listOrders: () => orders(),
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
    confirmOrder: (reference, revision) => saved('confirmOrder', { reference, revision }),
    undoConfirm: (reference) => saved('undoConfirm', { reference }),
    editLine: (reference, revision, edit) => saved('editLine', { reference, revision, edit }),
    addLine: (reference, revision, line) => saved('addLine', { reference, revision, line }),
    answerCancel: (reference, revision, cancel) => saved('answerCancel', { reference, revision, cancel }),
    moveDelivery: (reference, revision, day) => saved('moveDelivery', { reference, revision, day }),
    saveDeliveryTimes: async (setting) => deliverySetting.parse(await callUseCase('orders', 'saveDeliveryTimes', setting)),
  }
}
