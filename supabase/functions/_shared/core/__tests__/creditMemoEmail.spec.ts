import { describe, expect, it } from 'vitest'

import { creditMemoEmail, type CreditMemoFacts } from '../creditMemoEmail'

const facts: CreditMemoFacts = {
  kind: 'memo',
  language: 'en',
  business: 'Test Distributor',
  client: 'Test Hospitals',
  location: 'North campus',
  number: 'CM-12',
  issuedOn: '2026-12-07',
  invoice: '1042',
  invoiceDate: '2026-12-05',
  totalCents: 5150,
  lines: [
    { description: 'Romaine', unit: 'case', quantity: 2000, reason: 'damaged', amountCents: 4900 },
    { description: 'Limes', unit: 'lb', quantity: 1500, reason: 'price', amountCents: 250 },
  ],
  invoiceOwedCents: 20000,
  creditCents: 0,
}

describe('a credit memo email', () => {
  it('lists each line with why, the total, and what the invoice owes now', () => {
    const email = creditMemoEmail(facts)
    expect(email.title).toBe('Credit memo CM-12: $51.50 · Test Distributor')
    expect(email.body).toBe(
      'Test Distributor credited $51.50 on invoice 1042 of December 5, 2026 (North campus).\n\n2 × case, Romaine (damaged): $49.00\n1.5 × lb, Limes (price corrected): $2.50\nTotal credit: $51.50\n\nInvoice 1042 now owes $200.00.',
    )
    expect(email.why).toBe('You receive this as a billing contact of Test Hospitals.')
  })

  it('says when the invoice is paid and the credit kept, with the office’s note, in Spanish', () => {
    const email = creditMemoEmail({ ...facts, language: 'es', invoiceOwedCents: 0, creditCents: 5150, memo: 'Llegó mojada' })
    expect(email.title).toBe('Nota de crédito CM-12: $51.50 · Test Distributor')
    expect(email.body).toContain('2 × case, Romaine (dañado): $49.00')
    expect(email.body).toContain('Nota: Llegó mojada')
    expect(email.body).toContain('La factura 1042 está pagada por completo.\nSu saldo a favor: $51.50.')
  })

  it('says a voided memo is voided, and why', () => {
    const email = creditMemoEmail({ ...facts, kind: 'void', voidReason: 'Wrong invoice', invoiceOwedCents: 25150 })
    expect(email.title).toBe('Credit memo CM-12 voided · Test Distributor')
    expect(email.body).toBe('Credit memo CM-12 for $51.50 on invoice 1042 has been voided.\nReason: Wrong invoice\n\nInvoice 1042 now owes $251.50.')
  })
})
