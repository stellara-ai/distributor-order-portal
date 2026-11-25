import { StaleOrderError } from '@core/chefChanges'
import { deliverySetting } from '@core/deliverySetting'
import { invoiceColumns, invoiceDocument, invoiceRow } from '@core/invoiceRows'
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

const printerRows = z.array(z.object({ id: z.string(), name: z.string(), is_default: z.boolean() }))
const printAnswer = z.object({ status: z.enum(['sending', 'sent']) })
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
          .select(invoiceColumns)
          .eq('business_id', business.id)
          .eq('orders.reference', reference)
          .eq('status', 'issued')
          .single(),
        api().from('business_settings').select('invoice_options').eq('business_id', business.id).single(),
      ])
      if (invoice.error) throw new Error(`Reading the invoice failed: ${invoice.error.code}`)
      if (settings.error) throw new Error(`Reading the invoice settings failed: ${settings.error.code}`)
      const row = invoiceRow.parse(invoice.data)
      const { name, address, email, phone, brand } = business
      const issuer = {
        name,
        address,
        email,
        phone,
        ...(brand.primary ? { primaryColor: brand.primary } : {}),
        ...(brand.onPrimary ? { onPrimaryColor: brand.onPrimary } : {}),
      }
      // Read only when an invoice is asked for: the PDF library is large.
      const { drawInvoice } = await import('@core/invoicePdf')
      const pdf = await drawInvoice(invoiceDocument(row, issuer, settings.data.invoice_options))
      return { number: row.number, pdf: new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }) }
    },
    async listPrinters() {
      const { business } = await placeOf('admin')
      const { data, error } = await api().from('printers').select('id, name, is_default').eq('business_id', business.id).eq('active', true).order('is_default', { ascending: false }).order('name')
      if (error) throw new Error(`Reading the printers failed: ${error.code}`)
      return printerRows.parse(data).map(({ id, name, is_default: isDefault }) => ({ id, name, isDefault }))
    },
    printInvoice: async (reference, printerId, submitKey) => printAnswer.parse(await callUseCase('print', 'printInvoice', { reference, printerId, submitKey })).status,
    confirmOrder: (reference, revision) => saved('confirmOrder', { reference, revision }),
    undoConfirm: (reference) => saved('undoConfirm', { reference }),
    editLine: (reference, revision, edit) => saved('editLine', { reference, revision, edit }),
    addLine: (reference, revision, line) => saved('addLine', { reference, revision, line }),
    answerCancel: (reference, revision, cancel) => saved('answerCancel', { reference, revision, cancel }),
    moveDelivery: (reference, revision, day) => saved('moveDelivery', { reference, revision, day }),
    saveDeliveryTimes: async (setting) => deliverySetting.parse(await callUseCase('orders', 'saveDeliveryTimes', setting)),
  }
}
