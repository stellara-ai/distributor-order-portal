import { beforeEach, describe, expect, it } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { paymentDefaults } from '../../core/payments.ts'
import { agingReport, applyCredit, clientBalance, findPayments, listOwedInvoices, type PaymentStore, recordPayment, openingBalanceState, previewOpeningBalance, reverseApplication, reversePayment, saveBillingContacts, setOpeningBalance } from '../payments.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const client = id(1)
const owedNow = [
  { id: id(11), date: '2026-10-02', number: '1002', owedCents: 20000 },
  { id: id(10), date: '2026-10-01', number: '1001', owedCents: 10000 },
  { id: id(12), date: '2026-10-03', number: '1003', owedCents: 5000 },
]

const zero = { owedCents: 0, overdueCents: 0, currentCents: 0, overdue1to30Cents: 0, overdue31to60Cents: 0, overdue61to90Cents: 0, overdue90PlusCents: 0 }

let calls: unknown[][]
let mayManage: boolean
let recorded: { paymentId: string; creditCents: number } | undefined
let appliedBefore: number | undefined
let openingSet: { asOf: string; at: string; payments: number; cents: number } | undefined
let store: PaymentStore

beforeEach(() => {
  calls = []
  mayManage = true
  recorded = undefined
  appliedBefore = undefined
  openingSet = undefined
  store = {
    business: async () => ({ today: '2026-12-07', settings: paymentDefaults, mayManage }),
    owed: async (clientId) => (clientId === client ? owedNow : undefined),
    credits: async () => [
      { paymentId: id(31), receivedOn: '2026-11-20', creditCents: 300 },
      { paymentId: id(30), receivedOn: '2026-11-01', creditCents: 200 },
    ],
    recorded: async () => recorded,
    record: async (...call) => {
      calls.push(['record', ...call])
      return { paymentId: id(40), creditCents: 0 }
    },
    appliedBy: async () => appliedBefore,
    apply: async (...call) => {
      calls.push(['apply', ...call])
      return 500
    },
    reverse: async (...call) => {
      calls.push(['reverse', ...call])
      return 35000
    },
    invoicesBefore: async () => owedNow.map((invoice) => ({ ...invoice, clientId: client })),
    setOpeningBalance: async (...call) => {
      calls.push(['opening', ...call])
      return { payments: 1, cents: 15000 }
    },
    openingBalance: async () => openingSet,
    clientNames: async () => new Map([[client, 'Hospitales']]),
    owedLines: async (...call) => {
      calls.push(['owed', ...call])
      return []
    },
    creditOf: async () => 500,
    clientBalance: async (clientId) => (clientId === client ? { clientId, clientName: 'Hospitales', ...zero, owedCents: 35000, creditCents: 0, terms: { days: 30, own: false }, locations: [], billingContacts: [] } : undefined),
    agingRows: async () => [
      { clientId: id(2), clientName: 'Mercado', ...zero, owedCents: 5000, currentCents: 5000, creditCents: 0 },
      { clientId: id(3), clientName: 'Bistro', ...zero, owedCents: 9000, overdueCents: 9000, overdue31to60Cents: 9000, creditCents: 0 },
      { clientId: id(4), clientName: 'Cafe', ...zero, creditCents: 1200 },
    ],
    saveBillingContacts: async (...call) => {
      calls.push(['contacts', ...call])
      return []
    },
    findPayments: async (...call) => {
      calls.push(['find', ...call])
      return []
    },
    reverseApplication: async (...call) => {
      calls.push(['unapply', ...call])
      return 2500
    },
  }
})

const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? error.refusal : error))
const check = { clientId: client, amountCents: 32500, receivedOn: '2026-12-05', method: 'check', reference: '1234', requestId: id(9) }

describe('recording a payment', () => {
  it('pays the client’s owed invoices oldest first', async () => {
    await recordPayment(store, check)
    expect(calls[0]?.[2]).toEqual([
      { invoiceId: id(10), amountCents: 10000 },
      { invoiceId: id(11), amountCents: 20000 },
      { invoiceId: id(12), amountCents: 2500 },
    ])
  })

  it('pays only the invoices named, oldest first among them', async () => {
    await recordPayment(store, { ...check, amountCents: 30000, invoiceIds: [id(12), id(11)] })
    expect(calls[0]?.[2]).toEqual([
      { invoiceId: id(11), amountCents: 20000 },
      { invoiceId: id(12), amountCents: 5000 },
    ])
  })

  it('refuses an invoice named that is no longer owed, or another client', async () => {
    expect(await refusal(recordPayment(store, { ...check, invoiceIds: [id(99)] }))).toBe('stale')
    expect(await refusal(recordPayment(store, { ...check, clientId: id(2) }))).toBe('not_allowed')
    expect(calls).toEqual([])
  })

  it('refuses someone who may not keep payments', async () => {
    mayManage = false
    expect(await refusal(recordPayment(store, check))).toBe('not_allowed')
    expect(calls).toEqual([])
  })

  it('refuses a method the business does not take, a day to come and a bad amount', async () => {
    expect(await refusal(recordPayment(store, { ...check, method: 'card' }))).toBe('invalid')
    expect(await refusal(recordPayment(store, { ...check, receivedOn: '2026-12-08' }))).toBe('invalid')
    expect(await refusal(recordPayment(store, { ...check, amountCents: 12.5 }))).toBe('invalid')
    expect(await refusal(recordPayment(store, { ...check, requestId: 'again' }))).toBe('invalid')
    expect(calls).toEqual([])
  })

  it('answers a retry as the first time, recording nothing', async () => {
    recorded = { paymentId: id(40), creditCents: 0 }
    expect(await recordPayment(store, check)).toEqual(recorded)
    expect(calls).toEqual([])
  })
})

describe('applying credit', () => {
  const asked = { clientId: client, invoiceId: id(12), requestId: id(8) }

  it('applies as much as the credit and the invoice allow, the oldest payment first', async () => {
    expect(await applyCredit(store, asked)).toEqual({ appliedCents: 500 })
    expect(calls).toEqual([
      ['apply', client, [{ paymentId: id(30), amountCents: 200, invoiceId: id(12) }, { paymentId: id(31), amountCents: 300, invoiceId: id(12) }], id(8)],
    ])
  })

  it('never applies more than the credit or than the invoice owes', async () => {
    expect(await refusal(applyCredit(store, { ...asked, amountCents: 501 }))).toBe('invalid')
    expect(await refusal(applyCredit(store, { ...asked, invoiceId: id(10), amountCents: 10001 }))).toBe('invalid')
    expect(await refusal(applyCredit(store, { ...asked, invoiceId: id(99) }))).toBe('stale')
    expect(calls).toEqual([])
  })

  it('refuses someone who may not keep payments, and answers a retry as the first time', async () => {
    mayManage = false
    expect(await refusal(applyCredit(store, asked))).toBe('not_allowed')
    mayManage = true
    appliedBefore = 500
    expect(await applyCredit(store, asked)).toEqual({ appliedCents: 500 })
    expect(calls).toEqual([])
  })
})

describe('reversing a payment', () => {
  it('reverses with its kind and why', async () => {
    expect(await reversePayment(store, { paymentId: id(40), kind: 'bounced', reason: ' Returned by the bank ' })).toEqual({ unappliedCents: 35000 })
    expect(calls).toEqual([['reverse', id(40), 'bounced', 'Returned by the bank']])
  })

  it('needs a reason, and someone who may keep payments', async () => {
    expect(await refusal(reversePayment(store, { paymentId: id(40), kind: 'bounced', reason: '' }))).toBe('invalid')
    mayManage = false
    expect(await refusal(reversePayment(store, { paymentId: id(40), kind: 'mistake', reason: 'Twice' }))).toBe('not_allowed')
    expect(calls).toEqual([])
  })
})

describe('the opening balance', () => {
  it('settles every invoice before the day but those still open, and lists numbers not found', async () => {
    expect(await setOpeningBalance(store, { asOf: '2026-12-01', open: ['1002', '777'], requestId: id(7) })).toEqual({
      payments: 1,
      cents: 15000,
      open: ['1002'],
      notFound: ['777'],
    })
    expect(calls).toEqual([['opening', '2026-12-01', [id(10), id(12)], id(7)]])
  })

  it('refuses a day to come, and someone who may not keep payments', async () => {
    expect(await refusal(setOpeningBalance(store, { asOf: '2026-12-08', open: [], requestId: id(7) }))).toBe('invalid')
    mayManage = false
    expect(await refusal(setOpeningBalance(store, { asOf: '2026-12-01', open: [], requestId: id(7) }))).toBe('not_allowed')
    expect(calls).toEqual([])
  })
})

describe('before setting the opening balance', () => {
  it('shows what each client would have settled, oldest first, without changing anything', async () => {
    const preview = await previewOpeningBalance(store, { asOf: '2026-12-01', open: ['1002', '777'] })
    expect(preview.invoices.map((invoice) => [invoice.number, invoice.clientName])).toEqual([
      ['1001', 'Hospitales'],
      ['1002', 'Hospitales'],
      ['1003', 'Hospitales'],
    ])
    expect(preview.clients).toEqual([{ clientId: client, clientName: 'Hospitales', amountCents: 15000, invoices: 2 }])
    expect(preview.open).toEqual(['1002'])
    expect(preview.notFound).toEqual(['777'])
    expect(calls).toEqual([])
  })

  it('takes no numbers to mean every invoice is settled', async () => {
    expect((await previewOpeningBalance(store, { asOf: '2026-12-01' })).clients[0]?.amountCents).toBe(35000)
  })

  it('refuses a day to come, and someone who may not keep payments', async () => {
    expect(await refusal(previewOpeningBalance(store, { asOf: '2026-12-08' }))).toBe('invalid')
    mayManage = false
    expect(await refusal(previewOpeningBalance(store, { asOf: '2026-12-01' }))).toBe('not_allowed')
  })

  it('says whether and when it was set', async () => {
    expect(await openingBalanceState(store)).toEqual({ set: null })
    openingSet = { asOf: '2026-12-01', at: '2026-12-07T15:00:00Z', payments: 1, cents: 15000 }
    expect(await openingBalanceState(store)).toEqual({ set: openingSet })
  })
})

describe('reading what is owed and the payments', () => {
  it('gives a client’s credit with its invoices, and only then', async () => {
    expect(await listOwedInvoices(store, { clientId: client, overdueOnly: true })).toEqual({ invoices: [], methods: paymentDefaults.methods, creditCents: 500 })
    expect(await listOwedInvoices(store, undefined)).toEqual({ invoices: [], methods: paymentDefaults.methods })
    expect(calls).toEqual([['owed', { clientId: client, overdueOnly: true }], ['owed', {}]])
  })

  it('finds 50 payments unless asked for another number, and refuses a bad filter', async () => {
    await findPayments(store, { reference: ' 1234 ' })
    await findPayments(store, { invoiceId: id(10), limit: 5 })
    expect(calls).toEqual([
      ['find', { reference: '1234', limit: 50 }],
      ['find', { invoiceId: id(10), limit: 5 }],
    ])
    expect(await refusal(findPayments(store, { limit: 1000 }))).toBe('invalid')
  })
})

describe('moving an application', () => {
  it('takes it off its invoice with why', async () => {
    expect(await reverseApplication(store, { applicationId: id(50), reason: ' Wrong invoice ' })).toEqual({ returnedCents: 2500 })
    expect(calls).toEqual([['unapply', id(50), 'Wrong invoice']])
  })

  it('needs a reason, and someone who may keep payments', async () => {
    expect(await refusal(reverseApplication(store, { applicationId: id(50), reason: '' }))).toBe('invalid')
    mayManage = false
    expect(await refusal(reverseApplication(store, { applicationId: id(50), reason: 'x' }))).toBe('not_allowed')
    expect(calls).toEqual([])
  })
})

describe('a client’s balance and the aging report', () => {
  it('gives one of the business’s clients, and refuses another', async () => {
    expect((await clientBalance(store, { clientId: client })).owedCents).toBe(35000)
    await expect(clientBalance(store, { clientId: id(9) })).rejects.toMatchObject({ refusal: 'not_allowed' })
    await expect(clientBalance(store, { clientId: 'Hospitales' })).rejects.toMatchObject({ refusal: 'invalid' })
  })

  it('lists clients overdue first with the totals, or only those overdue', async () => {
    const all = await agingReport(store, {})
    expect(all.clients.map((row) => row.clientName)).toEqual(['Bistro', 'Mercado', 'Cafe'])
    expect(all.totals).toMatchObject({ owedCents: 14000, overdueCents: 9000, creditCents: 1200 })
    const late = await agingReport(store, { overdueOnly: true })
    expect(late.clients.map((row) => row.clientName)).toEqual(['Bistro'])
  })
})

describe('billing contacts', () => {
  it('saves the whole list, each getting statements and receipts unless said', async () => {
    await saveBillingContacts(store, { clientId: client, contacts: [{ email: 'ap@lemontree.test', name: ' ' }, { id: id(50), email: 'ana@lemontree.test', receivesReceipts: false }] })
    expect(calls).toEqual([
      [
        'contacts',
        client,
        [
          { email: 'ap@lemontree.test', receivesStatements: true, receivesReceipts: true },
          { id: id(50), email: 'ana@lemontree.test', receivesStatements: true, receivesReceipts: false },
        ],
      ],
    ])
  })

  it('refuses an email twice, one that is not an email, and more than 20', async () => {
    const twice = [{ email: 'ap@lemontree.test' }, { email: 'AP@lemontree.test' }]
    await expect(saveBillingContacts(store, { clientId: client, contacts: twice })).rejects.toMatchObject({ refusal: 'invalid' })
    await expect(saveBillingContacts(store, { clientId: client, contacts: [{ email: 'lemontree' }] })).rejects.toMatchObject({ refusal: 'invalid' })
    const many = Array.from({ length: 21 }, (_, n) => ({ email: `ap${n}@lemontree.test` }))
    await expect(saveBillingContacts(store, { clientId: client, contacts: many })).rejects.toMatchObject({ refusal: 'invalid' })
    expect(calls).toEqual([])
  })
})
