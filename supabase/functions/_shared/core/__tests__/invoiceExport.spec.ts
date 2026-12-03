import { describe, expect, it } from 'vitest'

import { exportName, invoiceCsv } from '../invoiceExport.ts'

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

  it('names the file by its days', () => {
    expect(exportName('2026-12-01', '2026-12-31', '2026-12-03')).toBe('invoices-2026-12-01-to-2026-12-31')
    expect(exportName(undefined, undefined, '2026-12-03')).toBe('invoices-start-to-2026-12-03')
  })
})
