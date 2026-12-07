import { describe, expect, it } from 'vitest'

import {
  prepareStatementInput,
  sendStatementInput,
  statementCsv,
  statementDayIsToday,
  statementFileName,
  statementNumber,
  statementSections,
  statementSettingsOf,
  statementHeadings,
  statementTotals,
  type StatementLine,
} from '../statements.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const line = (n: number, place: string, date: string, owedCents: number, daysOverdue = 0): StatementLine => ({
  invoiceId: id(n),
  number: String(1000 + n),
  date,
  dueOn: date,
  locationId: id(100 + place.length),
  locationName: place,
  totalCents: owedCents,
  paidCents: 0,
  owedCents,
  daysOverdue,
  revision: 1,
})

describe('a statement by location', () => {
  const lines = [line(3, 'Palmetto', '2026-10-20', 5000, 12), line(1, 'Hialeah', '2026-10-01', 10000, 40), line(2, 'Palmetto', '2026-10-01', 2500, 40)]

  it('groups the invoices by location, by name, each oldest first', () => {
    const sections = statementSections(lines)
    expect(sections.map((section) => section.locationName)).toEqual(['Hialeah', 'Palmetto'])
    expect(sections[1]?.lines.map((each) => each.number)).toEqual(['1002', '1003'])
  })

  it("adds each location's owed and overdue", () => {
    const palmetto = statementSections(lines)[1]
    expect(palmetto?.owedCents).toBe(7500)
    expect(palmetto?.overdueCents).toBe(7500)
  })

  it('subtracts the credit from what is due, never below zero', () => {
    const sections = statementSections(lines)
    expect(statementTotals(sections, 2000)).toEqual({ owedCents: 17500, overdueCents: 17500, creditCents: 2000, dueCents: 15500 })
    expect(statementTotals(sections, 50000).dueCents).toBe(0)
    expect(statementTotals([], 0)).toEqual({ owedCents: 0, overdueCents: 0, creditCents: 0, dueCents: 0 })
  })

  it('leaves out an invoice that owes nothing', () => {
    expect(statementSections([line(1, 'Hialeah', '2026-10-01', 0)])).toEqual([])
  })
})

describe('naming a statement', () => {
  it('numbers it with S-', () => expect(statementNumber(1042)).toBe('S-1042'))

  it('names its files safely', () => {
    expect(statementFileName({ number: 1042, client: 'Hospitales / Grupo', asOf: '2026-12-01' }, 'pdf')).toBe('2026-12-01_S-1042_Hospitales_Grupo.pdf')
    expect(statementFileName({ number: 7, client: 'Café Ñu', asOf: '2026-12-01' }, 'csv')).toBe('2026-12-01_S-7_Cafe_Nu.csv')
  })
})

describe('the spreadsheet', () => {
  const words = statementHeadings.en

  it('has one row per invoice in the summary order, amounts in dollars', () => {
    const csv = statementCsv(statementSections([line(2, 'Palmetto', '2026-10-01', 2500, 40), line(1, 'Hialeah', '2026-10-01', 10000, 0)]), words)
    expect(csv.split('\r\n')).toEqual([
      '﻿Location,Type,Number,Date,Due,Total,Paid,Owed,Days overdue,Reason',
      'Hialeah,Invoice,1001,2026-10-01,2026-10-01,100.00,0.00,100.00,0,',
      'Palmetto,Invoice,1002,2026-10-01,2026-10-01,25.00,0.00,25.00,40,',
      '',
    ])
  })

  it('puts each credit memo under its invoice, negative, so the rows add up to what it owes', () => {
    const credited: StatementLine = {
      ...line(1, 'Hialeah', '2026-10-01', 61400),
      totalCents: 120000,
      paidCents: 20000,
      credits: [
        { number: 'CM-1', date: '2026-10-03', cents: 38400, reasons: ['short'] },
        { number: 'CM-2', date: '2026-10-05', cents: 200, reasons: ['damaged', 'price'] },
      ],
    }
    const rows = statementCsv(statementSections([credited]), words).split('\r\n')
    expect(rows.slice(1, 4)).toEqual([
      'Hialeah,Invoice,1001,2026-10-01,2026-10-01,1200.00,200.00,614.00,0,',
      'Hialeah,Credit memo,CM-1,2026-10-03,,-384.00,,,,Short',
      'Hialeah,Credit memo,CM-2,2026-10-05,,-2.00,,,,"Damaged, Price corrected"',
    ])
    expect(statementCsv(statementSections([credited]), statementHeadings.es)).toContain('Hialeah,Nota de crédito,CM-1,2026-10-03,,-384.00,,,,Faltante')
  })

  it('never lets a name run as a formula', () => {
    expect(statementCsv(statementSections([line(1, '=HYPERLINK("x")', '2026-10-01', 100)]), words)).toContain('"=HYPERLINK(""x"")"')
  })
})

describe('the statement settings', () => {
  it('has a default for each', () => {
    expect(statementSettingsOf({})).toEqual({ day: 1, sending: 'review', includes: 'owed', grouping: 'client', copyTo: { business: true, accountant: false, people: [] }, attach: 'both' })
  })

  it('keeps what was saved and ignores what is not a choice', () => {
    expect(statementSettingsOf({ day: 'off', sending: 'automatic', grouping: 'nonsense', attach: 'pdf' })).toMatchObject({ day: 'off', sending: 'automatic', grouping: 'client', attach: 'pdf' })
    expect(statementSettingsOf({ day: 31 }).day).toBe(1)
  })

  it('knows the statement day', () => {
    expect(statementDayIsToday(1, '2026-12-01')).toBe(true)
    expect(statementDayIsToday(1, '2026-12-02')).toBe(false)
    expect(statementDayIsToday('off', '2026-12-01')).toBe(false)
  })
})

describe('what may be asked', () => {
  it('prepares for a client, as of a day or today', () => {
    expect(prepareStatementInput.safeParse({ clientId: id(1), requestId: id(2) }).success).toBe(true)
    expect(prepareStatementInput.safeParse({ clientId: id(1), asOf: '2026-12-01', replaces: id(3), requestId: id(2) }).success).toBe(true)
    expect(prepareStatementInput.safeParse({ clientId: 'x', requestId: id(2) }).success).toBe(false)
  })

  it('sends to its contacts, or to the addresses named, each once', () => {
    expect(sendStatementInput.safeParse({ statementId: id(1), requestId: id(2) }).success).toBe(true)
    expect(sendStatementInput.safeParse({ statementId: id(1), to: ['a@b.co'], requestId: id(2) }).success).toBe(true)
    expect(sendStatementInput.safeParse({ statementId: id(1), to: ['a@b.co', 'A@b.co'], requestId: id(2) }).success).toBe(false)
    expect(sendStatementInput.safeParse({ statementId: id(1), to: ['not an email'], requestId: id(2) }).success).toBe(false)
  })
})
