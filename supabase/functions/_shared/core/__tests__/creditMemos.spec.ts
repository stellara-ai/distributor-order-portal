import { describe, expect, it } from 'vitest'

import { type CreditableLine, creditedOn, creditLeft, lineCredit, planCreditMemo } from '../creditMemos'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const romaine: CreditableLine = { itemId: id(1), description: 'Romaine', unit: 'case', quantity: 10_000, unitPriceCents: 2450, amountCents: 24500, creditedQuantity: 0, creditedCents: 0 }
const limes: CreditableLine = { itemId: id(2), description: 'Limes', unit: 'lb', quantity: 2500, unitPriceCents: 199, amountCents: 498, creditedQuantity: 0, creditedCents: 0 }

describe('a credit memo line', () => {
  it('credits what was not kept at the price invoiced', () => {
    expect(lineCredit(romaine, { quantity: 2000, reason: 'damaged' })).toBe(4900)
    expect(lineCredit(limes, { quantity: 1500, reason: 'short' })).toBe(299)
  })

  it('credits a price too high by the difference, on the quantity named', () => {
    expect(lineCredit(romaine, { quantity: 10_000, reason: 'price', priceCents: 2200 })).toBe(2500)
  })

  it('says what is left once earlier memos took some', () => {
    expect(creditLeft({ ...romaine, creditedQuantity: 3000, creditedCents: 7350 })).toEqual({ quantity: 7000, cents: 17150 })
  })
})

describe('planning a credit memo', () => {
  it('gives each line’s credit and the total', () => {
    expect(planCreditMemo([romaine, limes], [
      { itemId: romaine.itemId, quantity: 1000, reason: 'refused' },
      { itemId: limes.itemId, quantity: 2500, reason: 'price', priceCents: 150 },
    ])).toEqual({ ok: true, totalCents: 2573, lines: [{ itemId: romaine.itemId, cents: 2450 }, { itemId: limes.itemId, cents: 123 }] })
  })

  it('refuses nothing, a line not on the invoice, or one named twice', () => {
    expect(planCreditMemo([romaine], [])).toEqual({ ok: false, problem: 'nothing' })
    expect(planCreditMemo([romaine], [{ itemId: id(9), quantity: 1000, reason: 'short' }])).toMatchObject({ problem: 'unknown_line' })
    expect(planCreditMemo([romaine], [
      { itemId: romaine.itemId, quantity: 1000, reason: 'short' },
      { itemId: romaine.itemId, quantity: 1000, reason: 'damaged' },
    ])).toMatchObject({ problem: 'twice' })
  })

  it('never credits more than was invoiced, counting earlier memos', () => {
    expect(planCreditMemo([romaine], [{ itemId: romaine.itemId, quantity: 11_000, reason: 'short' }])).toMatchObject({ problem: 'too_many' })
    const halfCredited = { ...romaine, creditedQuantity: 6000, creditedCents: 14700 }
    expect(planCreditMemo([halfCredited], [{ itemId: romaine.itemId, quantity: 5000, reason: 'short' }])).toMatchObject({ problem: 'too_many' })
    // Every case's price already credited down to a dollar: no more money left on the line.
    const priced = { ...romaine, creditedCents: 23500 }
    expect(planCreditMemo([priced], [{ itemId: romaine.itemId, quantity: 1000, reason: 'damaged' }])).toMatchObject({ problem: 'too_much' })
  })

  it('needs a lower price for a price correction', () => {
    expect(planCreditMemo([romaine], [{ itemId: romaine.itemId, quantity: 1000, reason: 'price' }])).toMatchObject({ problem: 'price_missing' })
    expect(planCreditMemo([romaine], [{ itemId: romaine.itemId, quantity: 1000, reason: 'price', priceCents: 2450 }])).toMatchObject({ problem: 'price_not_lower' })
  })

  it('counts only memos in force', () => {
    const memo = { id: id(5), number: 'CM-1', invoiceId: id(6), issuedAt: '2026-12-07T15:00:00Z', lines: [] }
    expect(creditedOn([{ ...memo, totalCents: 500, status: 'issued' }, { ...memo, totalCents: 900, status: 'void' }])).toBe(500)
  })
})
