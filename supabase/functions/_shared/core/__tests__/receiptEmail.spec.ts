import { describe, expect, it } from 'vitest'

import { receiptEmail, type ReceiptFacts } from '../receiptEmail'

const facts: ReceiptFacts = {
  kind: 'receipt',
  language: 'en',
  business: 'Test Distributor',
  client: 'Test Hospitals',
  receivedOn: '2026-12-07',
  amountCents: 324000,
  method: 'check',
  reference: '1234',
  invoices: ['1001', '1002', '1005'],
  creditCents: 0,
  owedCents: 51050,
}

describe('a payment receipt', () => {
  it('says what was received, how, the invoices it paid and what is still owed', () => {
    const email = receiptEmail(facts)
    expect(email.title).toBe('Payment received: $3,240.00 · Test Distributor')
    expect(email.body).toBe('Test Distributor received your payment of $3,240.00 on December 7, 2026 (check 1234).\nApplied to invoices 1001, 1002, 1005.\n\nStill owed: $510.50.')
    expect(email.why).toBe('You receive this as a billing contact of Test Hospitals.')
  })

  it('names one invoice alone, the credit kept, and nothing owed', () => {
    const email = receiptEmail({ ...facts, method: 'zelle', reference: undefined, invoices: ['1001'], creditCents: 2500, owedCents: 0 })
    expect(email.body).toBe('Test Distributor received your payment of $3,240.00 on December 7, 2026 (Zelle).\nApplied to invoice 1001.\nKept as credit: $25.00.\n\nNothing else is owed.')
  })

  it('in Spanish, formal', () => {
    const email = receiptEmail({ ...facts, language: 'es' })
    expect(email.title).toBe('Pago recibido: $3,240.00 · Test Distributor')
    expect(email.body).toContain('recibió su pago de $3,240.00 el 7 de diciembre de 2026 (cheque 1234).')
    expect(email.body).toContain('Aplicado a las facturas 1001, 1002, 1005.')
    expect(email.body).toContain('Aún adeuda: $510.50.')
  })

  it('a correction says it was reversed, why, and that its invoices are owed again', () => {
    const email = receiptEmail({ ...facts, kind: 'correction', reversal: 'bounced', owedCents: 375050 })
    expect(email.title).toBe('Payment reversed: $3,240.00 · Test Distributor')
    expect(email.body).toBe(
      'Your payment of $3,240.00 received on December 7, 2026 (check 1234) has been reversed.\nThe check was returned unpaid.\nThe invoices it paid are owed again.\n\nStill owed: $3,750.50.',
    )
  })
})
