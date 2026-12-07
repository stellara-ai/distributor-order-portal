import { describe, expect, it } from 'vitest'

import { RefusedError } from '@core/orderInput'

import { createPrototypePayments, type DemoInvoice } from '../prototypePayments'

const invoice = (number: string, date: string, totalCents: number): DemoInvoice => ({
  id: `invoice-${number}`,
  number,
  date,
  clientId: 'Hospitals',
  clientName: 'Hospitals',
  locationId: 'loc-1',
  locationName: 'Main kitchen',
  totalCents,
})
const three = [invoice('1001', '2026-10-01', 10000), invoice('1002', '2026-10-15', 20000), invoice('1003', '2026-11-20', 5000)]
const ids = three.map((item) => item.id)
const payment = (amountCents: number, requestId: string) => ({ clientId: 'Hospitals', amountCents, receivedOn: '2026-12-07', method: 'check' as const, reference: '1234', invoiceIds: ids, requestId })

/** The P.2 check on the demo's ledger: three invoices paid short, then over, reversed and moved; statuses follow. */
describe("the demo's payments", () => {
  it('a short payment pays the oldest in full and leaves the newest partly paid; reversing it brings all back', () => {
    const ledger = createPrototypePayments('2026-12-07', () => three)
    const { paymentId, creditCents } = ledger.recordPayment(payment(32000, 'r1'))
    expect(creditCents).toBe(0)
    expect(three.map((item) => ledger.of(item).status)).toEqual(['paid', 'paid', 'partly_paid'])
    expect(ledger.of(three[2] as DemoInvoice).owedCents).toBe(3000)
    // The same request records nothing new.
    expect(ledger.recordPayment(payment(32000, 'r1')).paymentId).toBe(paymentId)
    ledger.reversePayment(paymentId, 'bounced', 'Bounced')
    expect(three.map((item) => ledger.of(item).status)).toEqual(['unpaid', 'unpaid', 'unpaid'])
    expect(ledger.find({ paymentId })[0]?.reversed?.kind).toBe('bounced')
  })

  it('an over payment pays all three and keeps the rest as credit; moving one application returns it to credit to apply elsewhere', () => {
    const ledger = createPrototypePayments('2026-12-07', () => three)
    const { paymentId, creditCents } = ledger.recordPayment(payment(40000, 'r2'))
    expect(creditCents).toBe(5000)
    expect(three.map((item) => ledger.of(item).status)).toEqual(['paid', 'paid', 'paid'])
    expect(ledger.owed('Hospitals')).toMatchObject({ invoices: [], creditCents: 5000 })
    const moved = ledger.find({ paymentId })[0]?.applications.find((item) => item.invoiceNumber === '1003')
    expect(ledger.reverseApplication(moved?.id ?? '')).toBe(5000)
    expect(ledger.of(three[2] as DemoInvoice).status).toBe('unpaid')
    // Moved: only what came off goes on, though the client has more credit.
    expect(ledger.applyCredit('Hospitals', 'invoice-1003', 'r3', 5000)).toBe(5000)
    expect(ledger.owed('Hospitals')).toMatchObject({ invoices: [], creditCents: 5000 })
    expect(() => ledger.applyCredit('Hospitals', 'invoice-1003', 'r7', 100)).toThrow(RefusedError)
  })

  it('refuses a day after today, and an invoice no longer owed', () => {
    const ledger = createPrototypePayments('2026-12-07', () => three)
    expect(() => ledger.recordPayment({ ...payment(100, 'r4'), receivedOn: '2026-12-08' })).toThrow(RefusedError)
    ledger.recordPayment(payment(35000, 'r5'))
    expect(() => ledger.recordPayment(payment(100, 'r6'))).toThrow(RefusedError)
  })

  it('the opening balance settles every invoice before the day but those named, once, one payment per client', () => {
    const ledger = createPrototypePayments('2026-12-07', () => three)
    expect(ledger.openingBalance()).toBeNull()
    expect(ledger.previewOpening('2026-11-01').invoices.map((item) => item.number)).toEqual(['1001', '1002'])
    expect(() => ledger.previewOpening('2026-12-08')).toThrow(RefusedError)
    const done = ledger.setOpening('2026-11-01', ['1002', '9999'], 'o1')
    expect(done).toEqual({ payments: 1, cents: 10000, open: ['1002'], notFound: ['9999'] })
    expect(three.map((item) => ledger.of(item).status)).toEqual(['paid', 'unpaid', 'unpaid'])
    expect(ledger.find({ clientId: 'Hospitals' })[0]?.method).toBe('opening_balance')
    // The same request answers the same; any other is refused.
    expect(ledger.setOpening('2026-11-01', ['1002', '9999'], 'o1')).toEqual(done)
    expect(() => ledger.setOpening('2026-12-01', [], 'o2')).toThrow(RefusedError)
    expect(ledger.openingBalance()).toMatchObject({ asOf: '2026-11-01', payments: 1, cents: 10000 })
  })
})
