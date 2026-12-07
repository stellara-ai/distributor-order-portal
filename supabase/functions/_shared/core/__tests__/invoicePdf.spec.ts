import { PDFDocument, StandardFonts } from '@pdfme/pdf-lib'
import { describe, expect, it } from 'vitest'

import { defaultInvoiceOptions } from '../invoiceOptions.ts'
import { documentDate, drawInvoice, type InvoiceDocument, type InvoiceLine, invoiceTotal, printable, tableAmount, tableQuantity, wrapped } from '../invoicePdf.ts'

const line = (index: number): InvoiceLine => ({ itemCode: `C${index}`, description: `Product ${index}`, unit: 'Case', quantity: 1000, unitPrice: 100 })

function invoice(lines: InvoiceLine[], more: Partial<InvoiceDocument> = {}): InvoiceDocument {
  const party = { name: 'A kitchen', address: ['1 Example Street', 'Anytown, FL 00000'] }
  return {
    options: defaultInvoiceOptions,
    business: { ...party, email: 'office@example.com', phone: '(305) 555-0100', primaryColor: '#5b4cd9' },
    number: '1001',
    date: '2026-11-25',
    shipDate: '2026-11-25',
    billTo: party,
    shipTo: party,
    lines,
    ...more,
  }
}

async function pagesOf(document: InvoiceDocument): Promise<number> {
  return (await PDFDocument.load(await drawInvoice(document))).getPageCount()
}

describe('the invoice', () => {
  it.each([
    [1, 2],
    [31, 2],
    [32, 2],
    [47, 2],
    [58, 2],
    [95, 4],
  ])('of %i lines has %i pages, its two copies together', async (lines, pages) => {
    expect(await pagesOf(invoice(Array.from({ length: lines }, (_, index) => line(index))))).toBe(pages)
  })

  it('is letter size, with its file name as its title', async () => {
    const pdf = await PDFDocument.load(await drawInvoice(invoice([line(1)])))
    expect(pdf.getPage(0).getSize()).toEqual({ width: 612, height: 792 })
    expect(pdf.getTitle()).toBe('2026-11-25_1001_A_kitchen')
  })

  it('draws with any names, however long or in whatever alphabet', async () => {
    const long = 'Corazones de lechuga romana orgánica triplemente lavada '.repeat(6)
    const odd = { ...line(1), itemCode: 'CODE'.repeat(30), description: `${long} 漢字 🍋 “ñ”`, unit: long, quantity: 99_999_999, unitPrice: 99_999_999 }
    expect(await pagesOf(invoice([odd], { number: '9'.repeat(40), billTo: { name: long, address: Array(9).fill(long) } }))).toBe(2)
  })

  it('draws a revision, a replacement and a voided copy, however long the reason', async () => {
    expect(await pagesOf(invoice([line(1)], { revision: 2 }))).toBe(2)
    expect(await pagesOf(invoice([line(1)], { replaces: '1000' }))).toBe(2)
    const pdf = await PDFDocument.load(await drawInvoice(invoice([line(1)], { voided: { reason: 'Wrong price '.repeat(40) } })))
    expect(pdf.getPageCount()).toBe(2)
    expect(pdf.getTitle()).toBe('2026-11-25_1001_A_kitchen_void')
  })

  it('draws in every layout, with a delivery signed on paper', async () => {
    for (const tableLines of ['columns', 'grid', 'none'] as const) {
      const options = { ...defaultInvoiceOptions, tableLines, showCopyLabels: true, colorMode: 'color' as const }
      expect(await pagesOf(invoice([line(1)], { options, delivery: { date: '2026-11-25', signerName: 'Ana', signedOnPaper: true, note: 'x' } }))).toBe(2)
    }
  })

  it('prints a comment of any length under the signature, three lines at most', async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)
    expect(wrapped('Box three wet', font, 7, 1000, 3)).toEqual(['Box three wet'])
    expect(wrapped('word '.repeat(400), font, 7, 200, 3)).toHaveLength(3)
    expect(await pagesOf(invoice([line(1)], { delivery: { date: '2026-11-25', signerName: 'Ana', comment: 'Two cases came wet; driver took one back. '.repeat(7) } }))).toBe(2)
  })
})

describe('what the invoice says', () => {
  it('adds the lines up to the cent, part cases included', () => {
    const lines = [{ ...line(1), quantity: 500, unitPrice: 1999 }, { ...line(2), quantity: 3000, unitPrice: 2063 }]
    expect(invoiceTotal(lines)).toBe(1000 + 6189)
  })

  it('writes amounts, quantities and dates as the business’s invoices do', () => {
    expect([tableAmount(3998), tableAmount(133456)]).toEqual(['39.98', '1,334.56'])
    expect([tableQuantity(3000), tableQuantity(500), tableQuantity(12375)]).toEqual(['3', '0.5', '12.375'])
    expect(documentDate('2026-08-04')).toBe('8/4/2026')
  })

  it('keeps Spanish and typographic marks, and replaces only what the fonts lack', () => {
    expect(printable('Piña “grande” – 5 lb…')).toBe('Piña “grande” – 5 lb…')
    expect(printable('ñandú\t 漢')).toBe('ñandú ?')
  })
})
