import { describe, expect, it } from 'vitest'

import {
  agingOrder,
  agingTotals,
  allocate,
  balanceOf,
  daysOverdue,
  drawCredit,
  dueOn,
  invoiceStatus,
  openingBalancePlan,
  paymentSettingsOf,
  recordPaymentInput,
  reversePaymentInput,
  todayIn,
} from '../payments.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const owed = (n: number, date: string, number: string, owedCents: number) => ({ id: id(n), date, number, owedCents })

describe('spreading a payment over invoices', () => {
  const invoices = [owed(3, '2026-10-20', '1010', 5000), owed(1, '2026-10-01', '1002', 10000), owed(2, '2026-10-01', '1001', 2500)]

  it('pays the oldest first: by date, then by number', () => {
    expect(allocate(17500, invoices)).toEqual({
      applications: [
        { invoiceId: id(2), amountCents: 2500 },
        { invoiceId: id(1), amountCents: 10000 },
        { invoiceId: id(3), amountCents: 5000 },
      ],
      creditCents: 0,
    })
  })

  it('leaves the newest partly paid when short', () => {
    expect(allocate(12600, invoices)).toEqual({
      applications: [
        { invoiceId: id(2), amountCents: 2500 },
        { invoiceId: id(1), amountCents: 10000 },
        { invoiceId: id(3), amountCents: 100 },
      ],
      creditCents: 0,
    })
  })

  it('keeps what is over as credit on the client', () => {
    expect(allocate(20000, invoices).creditCents).toBe(2500)
    expect(allocate(500, []).creditCents).toBe(500)
  })

  it('orders numbers as numbers, not as text', () => {
    const sameDay = [owed(1, '2026-10-01', '1000', 100), owed(2, '2026-10-01', '999', 100)]
    expect(allocate(100, sameDay).applications).toEqual([{ invoiceId: id(2), amountCents: 100 }])
  })

  it('skips an invoice that owes nothing', () => {
    expect(allocate(100, [owed(1, '2026-10-01', '1', 0), owed(2, '2026-10-02', '2', 100)]).applications).toEqual([{ invoiceId: id(2), amountCents: 100 }])
  })

  it('takes whole cents above zero only', () => {
    expect(() => allocate(0, invoices)).toThrow(RangeError)
    expect(() => allocate(-5, invoices)).toThrow(RangeError)
    expect(() => allocate(10.5, invoices)).toThrow(RangeError)
  })
})

describe('applying credit', () => {
  const credits = [
    { paymentId: id(2), receivedOn: '2026-11-10', creditCents: 300 },
    { paymentId: id(1), receivedOn: '2026-11-01', creditCents: 200 },
  ]

  it('draws from the oldest payment first', () => {
    expect(drawCredit(credits, 400)).toEqual([
      { paymentId: id(1), amountCents: 200 },
      { paymentId: id(2), amountCents: 200 },
    ])
  })

  it('never draws more than the client has', () => {
    expect(() => drawCredit(credits, 501)).toThrow(RangeError)
    expect(() => drawCredit(credits, 0)).toThrow(RangeError)
  })
})

describe('what an invoice says', () => {
  it('is Unpaid, Partly paid or Paid', () => {
    expect(invoiceStatus(10000, 0)).toBe('unpaid')
    expect(invoiceStatus(10000, 1)).toBe('partly_paid')
    expect(invoiceStatus(10000, 10000)).toBe('paid')
  })

  it('is Paid when nothing is left to pay, such as a total credited in full', () => {
    expect(invoiceStatus(0, 0)).toBe('paid')
  })

  it('is due its terms after its date', () => {
    expect(dueOn('2026-10-15', 30)).toBe('2026-11-14')
    expect(dueOn('2026-12-31', 7)).toBe('2027-01-07')
    expect(dueOn('2026-10-15', 0)).toBe('2026-10-15')
  })

  it('is overdue only once past its due date and while something is owed', () => {
    expect(daysOverdue('2026-11-14', 100, '2026-11-14')).toBe(0)
    expect(daysOverdue('2026-11-14', 100, '2026-11-26')).toBe(12)
    expect(daysOverdue('2026-11-14', 0, '2026-11-26')).toBe(0)
  })

  it('counts days in the business’s time zone', () => {
    // 03:00 UTC on Dec 1 is still Nov 30 in Miami.
    const at = new Date('2026-12-01T03:00:00Z')
    expect(todayIn('America/New_York', at)).toBe('2026-11-30')
    expect(todayIn('UTC', at)).toBe('2026-12-01')
  })
})

describe('the business’s payment settings', () => {
  it('has a default for each, so nothing blocks the first payment', () => {
    expect(paymentSettingsOf({})).toEqual({ terms: 30, methods: ['check', 'bank_transfer', 'zelle', 'cash'] })
    expect(paymentSettingsOf(null)).toEqual(paymentSettingsOf({}))
  })

  it('keeps what was saved and drops what is not a choice', () => {
    expect(paymentSettingsOf({ terms: 15, methods: ['check', 'gold'] })).toEqual({ terms: 15, methods: ['check'] })
    expect(paymentSettingsOf({ terms: 13 }).terms).toBe(30)
  })
})

describe('a payment as asked', () => {
  const asked = { clientId: id(1), amountCents: 324000, receivedOn: '2026-12-03', method: 'check', reference: ' 1234 ', requestId: id(9) }

  it('takes whole cents, a real date and a known method', () => {
    expect(recordPaymentInput.parse(asked).reference).toBe('1234')
    expect(recordPaymentInput.safeParse({ ...asked, amountCents: 10.5 }).success).toBe(false)
    expect(recordPaymentInput.safeParse({ ...asked, amountCents: 0 }).success).toBe(false)
    expect(recordPaymentInput.safeParse({ ...asked, receivedOn: '2026-02-30' }).success).toBe(false)
    expect(recordPaymentInput.safeParse({ ...asked, method: 'opening_balance' }).success).toBe(false)
    expect(recordPaymentInput.safeParse({ ...asked, reference: 'x'.repeat(61) }).success).toBe(false)
  })

  it('never names an invoice twice', () => {
    expect(recordPaymentInput.safeParse({ ...asked, invoiceIds: [id(2), id(2)] }).success).toBe(false)
  })

  it('needs a reason to reverse', () => {
    expect(reversePaymentInput.safeParse({ paymentId: id(1), kind: 'bounced', reason: '  ' }).success).toBe(false)
    expect(reversePaymentInput.safeParse({ paymentId: id(1), kind: 'moved', reason: 'x' }).success).toBe(false)
  })
})

describe('the opening balance', () => {
  const before = [
    { ...owed(1, '2026-09-02', '900', 1000), clientId: id(7) },
    { ...owed(2, '2026-09-03', '901', 2000), clientId: id(7) },
    { ...owed(3, '2026-09-03', '902', 3000), clientId: id(8) },
  ]

  it('settles every invoice before the date except those still open', () => {
    expect(openingBalancePlan(before, [' 901 ', '555'])).toEqual({
      settle: [id(1), id(3)],
      open: ['901'],
      notFound: ['555'],
      byClient: [
        { clientId: id(7), amountCents: 1000, invoices: 1 },
        { clientId: id(8), amountCents: 3000, invoices: 1 },
      ],
    })
  })

  it('settles nothing when every invoice is still open', () => {
    expect(openingBalancePlan(before, ['900', '901', '902']).byClient).toEqual([])
  })
})

describe('balances and aging', () => {
  it('splits what is owed by how late, as the database does', () => {
    const lines = [
      { owedCents: 1000, daysOverdue: 0 },
      { owedCents: 2000, daysOverdue: 1 },
      { owedCents: 3000, daysOverdue: 30 },
      { owedCents: 4000, daysOverdue: 31 },
      { owedCents: 5000, daysOverdue: 90 },
      { owedCents: 6000, daysOverdue: 91 },
      { owedCents: 0, daysOverdue: 200 },
    ]
    expect(balanceOf(lines)).toEqual({
      owedCents: 21000,
      overdueCents: 20000,
      currentCents: 1000,
      overdue1to30Cents: 5000,
      overdue31to60Cents: 4000,
      overdue61to90Cents: 5000,
      overdue90PlusCents: 6000,
    })
    expect(balanceOf([]).owedCents).toBe(0)
  })

  it('puts the most overdue first, then the most owed, then by name, and adds every column', () => {
    const zero = balanceOf([])
    const rows = [
      { clientName: 'B', ...zero, owedCents: 100, creditCents: 0 },
      { clientName: 'A', ...zero, owedCents: 100, creditCents: 50 },
      { clientName: 'C', ...zero, owedCents: 900, overdueCents: 10, overdue1to30Cents: 10, creditCents: 0 },
    ]
    expect(agingOrder(rows).map((row) => row.clientName)).toEqual(['C', 'A', 'B'])
    expect(agingTotals(rows)).toMatchObject({ owedCents: 1100, overdueCents: 10, overdue1to30Cents: 10, creditCents: 50 })
  })
})
