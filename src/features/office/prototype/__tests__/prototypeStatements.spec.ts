import { describe, expect, it } from 'vitest'

import { RefusedError } from '@core/orderInput'
import type { OwedInvoiceLine } from '@core/payments'

import { createPrototypeStatements } from '../prototypeStatements'

const invoice = (id: string, owedCents: number, locationId = 'l1'): OwedInvoiceLine => ({
  id,
  number: id,
  date: '2026-11-01',
  dueOn: '2026-12-01',
  clientId: 'Lemon',
  clientName: 'Lemon',
  locationId,
  locationName: locationId,
  totalCents: owedCents,
  paidCents: 0,
  owedCents,
  daysOverdue: 6,
  status: 'unpaid',
})

function setUp(owed: OwedInvoiceLine[] = [invoice('1001', 5000), invoice('1002', 2500, 'l2')], openingSet = true) {
  const ledger = { owed: () => ({ invoices: owed, creditCents: 1000, methods: [] }), find: () => [], openingBalance: () => (openingSet ? { asOf: '2026-12-01' } : null) }
  return createPrototypeStatements('2026-12-07', ledger, () => ['ap@test.invalid'])
}

describe('the demo statements', () => {
  it('freezes what is owed by location, less credit, and answers a retry or a second ask the same day with it', () => {
    const statements = setUp()
    const first = statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r1' })
    expect(statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r1' })).toEqual(first)
    expect(statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r2' })).toEqual(first)
    const detail = statements.get(first.statementId as string)
    expect(detail.sections.map((section) => section.locationId)).toEqual(['l1', 'l2'])
    expect(detail.totals).toMatchObject({ owedCents: 7500, creditCents: 1000, dueCents: 6500 })
  })

  it("prepares one location's statement: its invoices only, no credit (the client's), one a day beside the client's own", () => {
    const statements = setUp()
    const whole = statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r1' })
    const north = statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', locationId: 'l2', requestId: 'r2' })
    expect(north.statementId).not.toBe(whole.statementId)
    expect(statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', locationId: 'l2', requestId: 'r3' })).toEqual(north)
    const detail = statements.get(north.statementId as string)
    expect(detail).toMatchObject({ locationId: 'l2', locationName: 'l2' })
    expect(detail.sections.map((section) => section.locationId)).toEqual(['l2'])
    expect(detail.totals).toMatchObject({ owedCents: 2500, creditCents: 0, dueCents: 2500 })
    expect(statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', locationId: 'l9', requestId: 'r4' })).toEqual({ statementId: null })
  })

  it('lists each credit memo in force under its invoice, frozen as it stood when prepared', () => {
    let memos = [{ number: 'CM-1', date: '2026-12-02', cents: 1500, reasons: ['short' as const] }]
    const ledger = {
      owed: () => ({ invoices: [{ ...invoice('1001', 3500), totalCents: 5000 }], creditCents: 0, methods: [] }),
      find: () => [],
      openingBalance: () => ({ asOf: '2026-12-01' }),
      creditsOf: (id: string) => (id === '1001' ? memos : []),
    }
    const statements = createPrototypeStatements('2026-12-07', ledger, () => [])
    const prepared = statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r1' })
    memos = []
    const [line] = statements.get(prepared.statementId as string).sections[0]!.lines
    expect(line).toMatchObject({ totalCents: 5000, owedCents: 3500, credits: [{ number: 'CM-1', cents: 1500, reasons: ['short'] }] })
  })

  it('prepares none when nothing is owed', () => {
    expect(setUp([]).prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r1' })).toEqual({ statementId: null })
  })

  it('prepares a draft again, sends it to the billing contacts, and never cancels it once sent', () => {
    const statements = setUp()
    const first = statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r1' })
    const again = statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r2', replaces: first.statementId as string })
    expect(again.statementId).not.toBe(first.statementId)
    expect(statements.get(first.statementId as string).status).toBe('canceled')
    const id = again.statementId as string
    expect(statements.send(id)).toEqual({ sent: 1, failed: 0 })
    expect(statements.get(id).sentTo).toEqual(['ap@test.invalid'])
    expect(() => statements.send(id)).toThrow(RefusedError)
    expect(statements.send(id, ['AR@test.invalid']).sent).toBe(1)
    expect(statements.get(id).sends.map((send) => send.round)).toEqual([1, 2])
    expect(() => statements.cancel(id, 'late')).toThrow(RefusedError)
  })

  it('sends nothing before the opening balance is set', () => {
    const statements = setUp(undefined, false)
    const { statementId } = statements.prepare({ clientId: 'Lemon', clientName: 'Lemon', requestId: 'r1' })
    expect(() => statements.send(statementId as string)).toThrow(RefusedError)
    expect(statements.get(statementId as string).status).toBe('draft')
  })
})
