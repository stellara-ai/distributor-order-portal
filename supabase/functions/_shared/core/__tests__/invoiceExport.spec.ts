import { describe, expect, it } from 'vitest'

import { exportName, invoiceCsv, orderCsv, viewExportName } from '../invoiceExport.ts'

const words = { number: 'Invoice', date: 'Date', delivery: 'Delivery', client: 'Client', location: 'Location', order: 'Order', total: 'Total', status: 'Status', signed: 'Signed', issued: 'Issued', void: 'Void', yes: 'Yes', no: 'No' }

describe('the invoice spreadsheet', () => {
  it('has a heading row and one row per invoice, amounts in dollars', () => {
    const csv = invoiceCsv([{ number: '55', date: '2026-12-02', deliveryDate: '2026-12-03', client: 'Hospitales', location: 'Palmetto General', reference: '1063', totalCents: 7000, status: 'issued', signedAt: '2026-12-03T15:00:00Z' }], words)
    expect(csv).toBe('﻿Invoice,Date,Delivery,Client,Location,Order,Total,Status,Signed\r\n55,2026-12-02,2026-12-03,Hospitales,Palmetto General,1063,70.00,Issued,Yes\r\n')
  })

  it('quotes commas and quotes, and never lets a name run as a formula', () => {
    const csv = invoiceCsv([{ number: '56', date: '2026-12-02', deliveryDate: '2026-12-02', client: 'Smith, "Big" Co', location: '=HYPERLINK(1)', reference: '1064', totalCents: 5, status: 'void' }], words)
    expect(csv).toContain('"Smith, ""Big"" Co","=HYPERLINK(1)",1064,0.05,Void,No')
  })

  it("the office's sheet says what each invoice was paid, owes, when it is due and how late; a void one leaves them empty", () => {
    const payments = { paid: 'Paid', owed: 'Owed', due: 'Due', overdue: 'Days overdue' }
    const csv = invoiceCsv(
      [
        { number: '57', date: '2026-11-01', deliveryDate: '2026-11-02', client: 'Hospitales', location: 'Palmetto', reference: '1065', totalCents: 10000, status: 'issued', payment: { paidCents: 2500, owedCents: 7500, dueOn: '2026-12-01', daysOverdue: 6 } },
        { number: '58', date: '2026-11-02', deliveryDate: '2026-11-02', client: 'Hospitales', location: 'Palmetto', reference: '1066', totalCents: 500, status: 'void' },
      ],
      { ...words, payments },
    )
    expect(csv).toBe(
      '﻿Invoice,Date,Delivery,Client,Location,Order,Total,Status,Signed,Paid,Owed,Due,Days overdue\r\n' +
        '57,2026-11-01,2026-11-02,Hospitales,Palmetto,1065,100.00,Issued,No,25.00,75.00,2026-12-01,6\r\n' +
        '58,2026-11-02,2026-11-02,Hospitales,Palmetto,1066,5.00,Void,No,,,,\r\n',
    )
  })

  it('names the file by its days', () => {
    expect(exportName('2026-12-01', '2026-12-31', '2026-12-03')).toBe('invoices-2026-12-01-to-2026-12-31')
    expect(exportName(undefined, undefined, '2026-12-03')).toBe('invoices-start-to-2026-12-03')
  })
})

const orderWords = {
  order: 'Order', sent: 'Sent', delivery: 'Delivery', client: 'Client', location: 'Location', status: 'Status', invoice: 'Invoice', products: 'Products',
  total: 'Total', unpriced: 'No price', sentBy: 'Sent by', statuses: { sent: 'To invoice', confirmed: 'Invoiced', delivered: 'Delivered', canceled: 'Canceled' },
}

describe('the orders spreadsheet', () => {
  it('has a heading row and one row per order, in the order given', () => {
    const csv = orderCsv(
      [
        { reference: '1063', sentDay: '2026-12-01', deliveryDate: '2026-12-02', client: 'Hospitales', location: 'Palmetto General', status: 'confirmed', invoiceNumber: '303072-B', products: 3, totalCents: 12345, unpriced: 0, sentBy: 'Ana' },
        { reference: '1064', sentDay: '2026-12-02', deliveryDate: '2026-12-03', client: 'Hotel', location: 'Banquet', status: 'sent', products: 2, totalCents: 500, unpriced: 1, sentBy: 'Luis' },
      ],
      orderWords,
    )
    expect(csv).toBe(
      '\uFEFFOrder,Sent,Delivery,Client,Location,Status,Invoice,Products,Total,No price,Sent by\r\n' +
        '1063,2026-12-01,2026-12-02,Hospitales,Palmetto General,Invoiced,303072-B,3,123.45,0,Ana\r\n' +
        '1064,2026-12-02,2026-12-03,Hotel,Banquet,To invoice,,2,5.00,1,Luis\r\n',
    )
  })

  it('never lets a name run as a formula', () => {
    const csv = orderCsv([{ reference: '1', sentDay: '2026-12-01', deliveryDate: '2026-12-01', client: '+cmd', location: 'A, B', status: 'canceled', products: 0, totalCents: 0, unpriced: 0, sentBy: '@x' }], orderWords)
    expect(csv).toContain('"+cmd","A, B",Canceled,,0,0.00,0,"@x"')
  })

  it('names an orders file by its days, or by its view', () => {
    expect(exportName('2026-12-01', undefined, '2026-12-04', 'orders')).toBe('orders-2026-12-01-to-2026-12-04')
    expect(viewExportName('ready', '2026-12-04', 'orders')).toBe('orders-ready-2026-12-04')
  })
})
