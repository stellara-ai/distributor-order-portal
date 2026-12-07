/**
 * What a statement's email says to the client's billing contacts (payments-spec.md, section 8), and
 * the office's notices about statements, in English or Spanish (formal). Pure, no I/O.
 */
import type { Cents } from './money.ts'
import { statementNumber, type StatementTotals } from './statements.ts'

export type Language = 'en' | 'es'

export interface StatementEmailFacts {
  language: Language
  business: string
  client: string
  /** Set on a location's own statement. */
  location?: string
  number: number
  asOf: string
  terms: number
  totals: StatementTotals
  locations: { name: string; owedCents: Cents }[]
  /** Attached, or too large to attach and linked instead. */
  pdf: { attached: true } | { attached: false; url: string }
  /** The spreadsheet's link, when the business sends it. */
  sheetUrl?: string
}

const words = {
  en: {
    locale: 'en-US',
    subject: (business: string, number: string, client: string, month: string) => `${business} statement ${number} · ${client} · ${month}`,
    intro: (number: string, client: string, day: string) => `Statement ${number} for ${client}, as of ${day}.`,
    owed: 'Total owed',
    overdue: 'Overdue',
    credit: 'Credit',
    due: 'Amount due',
    terms: 'Terms',
    onReceipt: 'due on receipt',
    days: (days: number) => `${days} days`,
    byLocation: 'By location:',
    pay: (business: string) => `Please pay by check to ${business}.`,
    attached: 'The statement is attached as a PDF, with a copy of each invoice.',
    tooLarge: 'The statement, with a copy of each invoice, is too large to attach: open it with the button below.',
    sheet: (url: string) => `The spreadsheet: ${url}`,
    openSheet: 'Open the spreadsheet',
    openPdf: 'Open the statement',
    why: (client: string) => `You receive this as a billing contact of ${client}.`,
  },
  es: {
    locale: 'es-US',
    subject: (business: string, number: string, client: string, month: string) => `${business} estado de cuenta ${number} · ${client} · ${month}`,
    intro: (number: string, client: string, day: string) => `Estado de cuenta ${number} de ${client}, al ${day}.`,
    owed: 'Total adeudado',
    overdue: 'Vencido',
    credit: 'Saldo a favor',
    due: 'Importe a pagar',
    terms: 'Plazo',
    onReceipt: 'al recibir',
    days: (days: number) => `${days} días`,
    byLocation: 'Por local:',
    pay: (business: string) => `Por favor pague con cheque a nombre de ${business}.`,
    attached: 'El estado de cuenta va adjunto en PDF, con una copia de cada factura.',
    tooLarge: 'El estado de cuenta, con una copia de cada factura, es demasiado grande para adjuntarlo: ábralo con el botón de abajo.',
    sheet: (url: string) => `La hoja de cálculo: ${url}`,
    openSheet: 'Abrir la hoja de cálculo',
    openPdf: 'Abrir el estado de cuenta',
    why: (client: string) => `Lo recibe como contacto de facturación de ${client}.`,
  },
} as const

const money = (cents: Cents, locale: string) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(cents / 100)
const dated = (date: string, locale: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

/** The email: its subject (as title), its text, its button and why it came. */
export function statementEmail(facts: StatementEmailFacts): { title: string; body: string; link?: string; open: string; why: string } {
  const said = words[facts.language]
  const number = statementNumber(facts.number)
  const client = facts.location ? `${facts.client} · ${facts.location}` : facts.client
  const amount = (cents: Cents) => money(cents, said.locale)
  const { totals } = facts
  const lines = [
    said.intro(number, client, dated(facts.asOf, said.locale, { month: 'long', day: 'numeric', year: 'numeric' })),
    '',
    `${said.owed}: ${amount(totals.owedCents)}`,
    ...(totals.overdueCents > 0 ? [`${said.overdue}: ${amount(totals.overdueCents)}`] : []),
    ...(totals.creditCents > 0 ? [`${said.credit}: -${amount(totals.creditCents)}`] : []),
    `${said.due}: ${amount(totals.dueCents)}`,
    `${said.terms}: ${facts.terms === 0 ? said.onReceipt : said.days(facts.terms)}`,
    ...(facts.locations.length > 1 ? ['', said.byLocation, ...facts.locations.map((place) => `${place.name}: ${amount(place.owedCents)}`)] : []),
    '',
    said.pay(facts.business),
    facts.pdf.attached ? said.attached : said.tooLarge,
    ...(!facts.pdf.attached && facts.sheetUrl ? [said.sheet(facts.sheetUrl)] : []),
  ]
  const link = facts.pdf.attached ? facts.sheetUrl : facts.pdf.url
  return {
    title: said.subject(facts.business, number, client, dated(facts.asOf, said.locale, { month: 'long', year: 'numeric' })),
    body: lines.join('\n'),
    ...(link ? { link } : {}),
    open: facts.pdf.attached ? said.openSheet : said.openPdf,
    why: said.why(facts.client),
  }
}

export type StatementNotice = 'statements_ready' | 'statements_sent' | 'statement_failed'

const notices = {
  en: {
    statements_ready: (count: number) => ({ title: `Statements ready (${count})`, body: 'Review them and tap Send.' }),
    statements_sent: (count: number) => ({ title: `Statements sent (${count})`, body: 'They went to the billing contacts.' }),
    statement_failed: (number: string, client: string) => ({ title: `Statement ${number} not sent`, body: `It could not reach every address for ${client}. Open it and tap Try again.` }),
  },
  es: {
    statements_ready: (count: number) => ({ title: `Estados de cuenta listos (${count})`, body: 'Revíselos y toque Enviar.' }),
    statements_sent: (count: number) => ({ title: `Estados de cuenta enviados (${count})`, body: 'Se enviaron a los contactos de facturación.' }),
    statement_failed: (number: string, client: string) => ({ title: `Estado de cuenta ${number} no enviado`, body: `No llegó a todas las direcciones de ${client}. Ábralo y toque Reintentar.` }),
  },
} as const

/** An office notice about statements, in the person's language. */
export function statementNotice(kind: StatementNotice, language: Language, facts: { count: number; number?: number; client?: string }): { title: string; body: string } {
  const said = notices[language]
  if (kind === 'statement_failed') return said.statement_failed(statementNumber(facts.number ?? 0), facts.client ?? '')
  return said[kind](facts.count)
}
