import { describe, expect, it } from 'vitest'

import { invoiceFileName } from '../invoiceFileName.ts'

const invoice = { date: '2026-11-26', number: '5', shipTo: { name: 'Coral Gables Hospital' } }
const at = (name: string) => invoiceFileName({ ...invoice, shipTo: { name } })

describe("the name of an invoice's file", () => {
  it('is the date, the number and the location', () => {
    expect(invoiceFileName(invoice)).toBe('2026-11-26_5_Coral_Gables_Hospital.pdf')
    expect(invoiceFileName({ ...invoice, number: 'HIA-1001' })).toBe('2026-11-26_HIA-1001_Coral_Gables_Hospital.pdf')
  })

  it('has plain letters and single underscores', () => {
    expect(at("  St. Mary's  Café ")).toBe('2026-11-26_5_St_Marys_Cafe.pdf')
    expect(at('Niño/Niña & Co. #2')).toBe('2026-11-26_5_Nino_Nina_Co_2.pdf')
    expect(at('../../otra')).toBe('2026-11-26_5_otra.pdf')
    expect(at('病院')).toBe('2026-11-26_5.pdf')
  })

  it('tells the copies of one invoice apart', () => {
    const delivery = { date: '2026-11-26' }
    const names = [
      invoiceFileName(invoice),
      invoiceFileName({ ...invoice, revision: 2 }),
      invoiceFileName({ ...invoice, delivery }),
      invoiceFileName({ ...invoice, delivery: { ...delivery, early: true } }),
      invoiceFileName({ ...invoice, delivery: { ...delivery, signedOnPaper: true } }),
      invoiceFileName({ ...invoice, revision: 2, delivery }),
      invoiceFileName({ ...invoice, voided: { reason: 'x' } }),
    ]
    expect(names.map((name) => name.replace('2026-11-26_5_Coral_Gables_Hospital', ''))).toEqual([
      '.pdf',
      '_r2.pdf',
      '_signed.pdf',
      '_signed_before_delivery.pdf',
      '_signed_on_paper.pdf',
      '_r2_signed.pdf',
      '_void.pdf',
    ])
  })
})
