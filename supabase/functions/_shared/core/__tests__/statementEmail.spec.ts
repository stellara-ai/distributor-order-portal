import { describe, expect, it } from 'vitest'

import { statementEmail, statementNotice } from '../statementEmail.ts'

const facts = {
  business: 'LAMO',
  client: 'Hospitales',
  number: 1042,
  asOf: '2026-12-01',
  terms: 30,
  totals: { owedCents: 1234567, overdueCents: 500000, creditCents: 0, dueCents: 1234567 },
  locations: [
    { name: 'Hialeah', owedCents: 34567 },
    { name: 'Palmetto', owedCents: 1200000 },
  ],
  sheetUrl: 'https://files.example/s.csv',
}

describe('the statement email', () => {
  it('says what is owed, where, by when and how, with the PDF attached and the spreadsheet a tap away', () => {
    const email = statementEmail({ ...facts, language: 'en', pdf: { attached: true } })
    expect(email.title).toBe('LAMO statement S-1042 · Hospitales · December 2026')
    expect(email.body).toContain('Amount due: $12,345.67')
    expect(email.body).toContain('Overdue: $5,000.00')
    expect(email.body).toContain('Hialeah: $345.67')
    expect(email.body).toContain('Terms: 30 days')
    expect(email.body).toContain('Please pay by check to LAMO.')
    expect(email.body).toContain('The statement is attached as a PDF')
    expect(email.link).toBe('https://files.example/s.csv')
    expect(email.open).toBe('Open the spreadsheet')
  })

  it('takes the credit off what is due', () => {
    const email = statementEmail({ ...facts, totals: { ...facts.totals, creditCents: 4567, dueCents: 1230000 }, language: 'en', pdf: { attached: true } })
    expect(email.body).toContain('Credit: -$45.67')
    expect(email.body).toContain('Amount due: $12,300.00')
  })

  it('links the PDF when it is too large to attach, and gives the spreadsheet as an address', () => {
    const email = statementEmail({ ...facts, language: 'en', pdf: { attached: false, url: 'https://files.example/s.pdf' } })
    expect(email.link).toBe('https://files.example/s.pdf')
    expect(email.open).toBe('Open the statement')
    expect(email.body).toContain('too large to attach')
    expect(email.body).toContain('https://files.example/s.csv')
  })

  it('has no spreadsheet when the business sends the PDF only', () => {
    const email = statementEmail({ ...facts, sheetUrl: undefined, language: 'en', pdf: { attached: true } })
    expect(email.link).toBeUndefined()
    expect(email.body).not.toContain('spreadsheet')
  })

  it('is said in Spanish, formally', () => {
    const email = statementEmail({ ...facts, language: 'es', pdf: { attached: true } })
    expect(email.title).toBe('LAMO estado de cuenta S-1042 · Hospitales · diciembre de 2026')
    expect(email.body).toContain('Por favor pague con cheque a nombre de LAMO.')
    expect(email.open).toBe('Abrir la hoja de cálculo')
  })
})

describe('the office notices', () => {
  it('counts the statements ready to review, or sent', () => {
    expect(statementNotice('statements_ready', 'en', { count: 3 })).toEqual({ title: 'Statements ready (3)', body: 'Review them and tap Send.' })
    expect(statementNotice('statements_sent', 'es', { count: 1 })).toEqual({ title: 'Estados de cuenta enviados (1)', body: 'Se enviaron a los contactos de facturación.' })
  })

  it('names the one that could not be sent', () => {
    expect(statementNotice('statement_failed', 'en', { count: 1, number: 1042, client: 'Hospitales' })).toEqual({
      title: 'Statement S-1042 not sent',
      body: 'It could not reach every address for Hospitales. Open it and tap Try again.',
    })
  })
})
