import { PDFDocument, StandardFonts } from '@pdfme/pdf-lib'
import { describe, expect, it } from 'vitest'

import { drawStatement, type StatementDocument } from '../statementPdf.ts'
import { type StatementLine, statementSections, statementTotals } from '../statements.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const line = (n: number, place: string, owedCents: number): StatementLine => ({
  invoiceId: id(n),
  number: String(1000 + n),
  date: '2026-10-01',
  dueOn: '2026-10-31',
  locationId: id(100 + place.length),
  locationName: place,
  totalCents: owedCents,
  paidCents: 0,
  owedCents,
  daysOverdue: 37,
  revision: 1,
})

/** An invoice's PDF stand-in: its pages, each with a size to tell them apart. */
async function invoicePdf(pages: number, width: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (let page = 0; page < pages; page += 1) doc.addPage([width, 792]).drawText(`invoice ${width}`, { x: 20, y: 20, font, size: 8 })
  return doc.save()
}

function statement(lines: StatementLine[], more: Partial<StatementDocument> = {}): StatementDocument {
  const sections = statementSections(lines)
  return {
    language: 'en',
    business: { name: 'A distributor', address: ['1 Example Street', 'Anytown, FL 00000'], email: 'office@example.com', phone: '(305) 555-0100' },
    client: 'A hospital group',
    number: 1042,
    asOf: '2026-12-01',
    terms: 30,
    sections,
    totals: statementTotals(sections, 500),
    voided: [{ number: '999', replacedBy: '1005' }],
    ...more,
  }
}

describe('the statement PDF', () => {
  it('is the summary, then each location: its divider and its invoices in order', async () => {
    const lines = [line(2, 'Palmetto', 2500), line(1, 'Hialeah', 10000), line(3, 'Palmetto', 700)]
    const pdfs = new Map([
      [id(1), await invoicePdf(2, 601)],
      [id(2), await invoicePdf(2, 602)],
      [id(3), await invoicePdf(1, 603)],
    ])
    const doc = await PDFDocument.load(await drawStatement(statement(lines), pdfs))
    expect(doc.getPages().map((page) => Math.round(page.getWidth()))).toEqual([612, 612, 601, 601, 612, 602, 602, 603])
    expect(doc.getTitle()).toBe('Statement S-1042')
  })

  it('leaves out an invoice without its PDF, and still lists it', async () => {
    const doc = await PDFDocument.load(await drawStatement(statement([line(1, 'Hialeah', 100)]), new Map()))
    expect(doc.getPageCount()).toBe(2)
  })

  it('runs to more summary pages for many invoices', async () => {
    const many = Array.from({ length: 120 }, (_, index) => line(index + 1, 'Hialeah', 100))
    const doc = await PDFDocument.load(await drawStatement(statement(many), new Map()))
    expect(doc.getPageCount()).toBeGreaterThan(3)
  })

  it('is drawn in Spanish too, with long names', async () => {
    const lines = [line(1, 'Hospital General de Palmetto, Departamento de Nutrición y Servicios de Alimentos', 100)]
    const bytes = await drawStatement(statement(lines, { language: 'es', client: 'Grupo de Hospitales del Sur de la Florida, Cuentas por Pagar' }), new Map())
    expect((await PDFDocument.load(bytes)).getTitle()).toBe('Estado de cuenta S-1042')
  })

  it('lists each credit memo under its invoice, in English and Spanish, onto more pages when they run long', async () => {
    const credited = (n: number): StatementLine => ({
      ...line(n, 'Hialeah', 81600),
      totalCents: 120000,
      credits: [
        { number: `CM-${n}`, date: '2026-10-03', cents: 38400, reasons: ['short', 'damaged', 'refused', 'price'] },
        { number: `CM-${n + 1000}`, date: '2026-10-04', cents: 100, reasons: ['price'] },
      ],
    })
    for (const language of ['en', 'es'] as const) {
      const one = await PDFDocument.load(await drawStatement(statement([credited(1)], { language }), new Map()))
      expect(one.getPageCount()).toBe(2)
    }
    const fewRows = await PDFDocument.load(await drawStatement(statement(Array.from({ length: 40 }, (_, index) => line(index + 1, 'Hialeah', 100))), new Map()))
    const memoRows = await PDFDocument.load(await drawStatement(statement(Array.from({ length: 40 }, (_, index) => credited(index + 1))), new Map()))
    expect(memoRows.getPageCount()).toBeGreaterThan(fewRows.getPageCount())
  })
})
