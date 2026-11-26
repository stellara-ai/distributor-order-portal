import { invoiceReady } from '@core/invoicing'
import type { InvoiceLine } from '@core/invoicePdf'
import { readInvoiceOptions } from '@core/invoiceOptions'

import type { OfficeInvoice } from '../model/invoice'
import type { OfficeOrder } from '../model'

// Invented, like everything the prototype shows. The real details come from the database.
const business = {
  name: 'Mercado',
  address: ['100 Example Street', 'Miami, FL 33100'],
  email: 'office@mercado.example.com',
  phone: '(305) 555-0100',
  primaryColor: '#7c3aed',
  onPrimaryColor: '#ffffff',
}
const billingAddress = ['200 Example Avenue', 'Miami, FL 33100']
const deliveryAddress = ['300 Example Road, loading dock', 'Hialeah, FL 33010']

function linesOf(order: OfficeOrder): InvoiceLine[] {
  const products = order.lines.map(({ productId, name, unit, quantity, unitPrice }) => ({
    itemCode: `P ${productId.slice(0, 8).toUpperCase()}`,
    description: name.en,
    unit: unit.en,
    quantity,
    unitPrice,
  }))
  const requests = order.requests.map(({ text, quantity, unitPrice = null }) => ({ itemCode: '', description: text, unit: '', quantity, unitPrice }))
  return [...products, ...requests].filter((line): line is InvoiceLine => line.quantity > 0 && line.unitPrice !== null)
}

/** What the server will do: draw the invoice once it exists, dated the day it is delivered. The number stands in for the business's next. */
export async function prototypeInvoice(order: OfficeOrder): Promise<OfficeInvoice> {
  if (!invoiceReady(order, new Date().toISOString())) throw new Error(`Order ${order.reference} has no invoice yet.`)
  // Read only when an invoice is asked for: the PDF library is large.
  const { drawInvoice } = await import('@core/invoicePdf')
  const number = String(4000 + Number(order.reference))
  const pdf = await drawInvoice({
    options: readInvoiceOptions(undefined),
    business,
    number,
    date: order.deliveryDate,
    shipDate: order.deliveryDate,
    billTo: { name: order.location.clientName, address: billingAddress },
    shipTo: { name: order.location.name, address: deliveryAddress },
    lines: linesOf(order),
  })
  return { number, pdf: new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }) }
}
