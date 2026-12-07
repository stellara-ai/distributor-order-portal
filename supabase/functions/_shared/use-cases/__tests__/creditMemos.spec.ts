import { beforeEach, describe, expect, it } from 'vitest'

import type { CreditableInvoice } from '../../core/creditMemos.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { type CreditMemoStore, creditMemos, issueCreditMemo, voidCreditMemo } from '../creditMemos.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const invoiceId = id(1)
const line = id(2)

let calls: unknown[][]
let mayManage: boolean
let invoice: CreditableInvoice | undefined
let issuedBefore: Awaited<ReturnType<CreditMemoStore['issuedBy']>>
let store: CreditMemoStore

beforeEach(() => {
  calls = []
  mayManage = true
  issuedBefore = undefined
  invoice = {
    invoiceId,
    number: '1042',
    creditable: true,
    lines: [{ itemId: line, description: 'Romaine', unit: 'case', quantity: 10_000, unitPriceCents: 2450, amountCents: 24500, creditedQuantity: 0, creditedCents: 0 }],
    memos: [],
  }
  store = {
    mayManage: async () => mayManage,
    issuedBy: async () => issuedBefore,
    invoice: async (asked) => (asked === invoiceId ? invoice : undefined),
    issue: async (...call) => {
      calls.push(['issue', ...call])
      return { memoId: id(9), number: 'CM-1', totalCents: 4900, returnedCents: 0 }
    },
    void: async (...call) => {
      calls.push(['void', ...call])
      return { memoId: id(9), number: 'CM-1', voided: true }
    },
  }
})

const asked = { invoiceId, lines: [{ itemId: line, quantity: 2000, reason: 'damaged' }], memo: ' Wet boxes ', requestId: id(20) }

describe('issuing a credit memo', () => {
  it('issues the lines asked on a delivered invoice', async () => {
    await expect(issueCreditMemo(store, asked)).resolves.toMatchObject({ number: 'CM-1', totalCents: 4900 })
    expect(calls).toEqual([['issue', invoiceId, [{ itemId: line, quantity: 2000, reason: 'damaged' }], 'Wet boxes', id(20)]])
  })

  it('answers a retry as the first time, issuing nothing', async () => {
    issuedBefore = { memoId: id(9), number: 'CM-1', totalCents: 4900, returnedCents: 0 }
    await expect(issueCreditMemo(store, asked)).resolves.toEqual(issuedBefore)
    expect(calls).toEqual([])
  })

  it('refuses whoever does not keep payments', async () => {
    mayManage = false
    await expect(issueCreditMemo(store, asked)).rejects.toMatchObject({ refusal: 'not_allowed' })
  })

  it('refuses an invoice not delivered, or not the business’s', async () => {
    invoice = { ...invoice!, creditable: false }
    await expect(issueCreditMemo(store, asked)).rejects.toMatchObject({ refusal: 'closed' })
    invoice = undefined
    await expect(issueCreditMemo(store, asked)).rejects.toMatchObject({ refusal: 'not_allowed' })
  })

  it('refuses more than was invoiced, and a line no longer on the invoice', async () => {
    await expect(issueCreditMemo(store, { ...asked, lines: [{ itemId: line, quantity: 11_000, reason: 'short' }] })).rejects.toMatchObject({ refusal: 'invalid', message: 'too_many' })
    await expect(issueCreditMemo(store, { ...asked, lines: [{ itemId: id(3), quantity: 1000, reason: 'short' }] })).rejects.toMatchObject({ refusal: 'stale' })
    expect(calls).toEqual([])
  })

  it('refuses input that is not a memo', async () => {
    await expect(issueCreditMemo(store, { ...asked, lines: [] })).rejects.toBeInstanceOf(RefusedError)
  })
})

describe('reading and voiding', () => {
  it('reads an invoice’s lines and memos for whoever keeps payments', async () => {
    await expect(creditMemos(store, { invoiceId })).resolves.toMatchObject({ number: '1042' })
    await expect(creditMemos(store, { invoiceId: id(4) })).rejects.toMatchObject({ refusal: 'not_allowed' })
    mayManage = false
    await expect(creditMemos(store, { invoiceId })).rejects.toMatchObject({ refusal: 'not_allowed' })
  })

  it('voids a memo with why', async () => {
    await expect(voidCreditMemo(store, { memoId: id(9), reason: ' Wrong invoice ' })).resolves.toMatchObject({ voided: true })
    expect(calls).toEqual([['void', id(9), 'Wrong invoice']])
    await expect(voidCreditMemo(store, { memoId: id(9), reason: ' ' })).rejects.toBeInstanceOf(RefusedError)
  })
})
