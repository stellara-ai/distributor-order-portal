/**
 * What a credit memo's email says to the client's billing contacts, and the short notice when a memo
 * already emailed is voided, in English or Spanish (formal). Its lines are in the email itself, so
 * nothing needs opening. Pure, no I/O.
 */
import type { CreditReason } from './creditMemos.ts'
import type { Cents, Thousandths } from './money.ts'
import type { Language } from './statementEmail.ts'

export const creditNoticeKinds = ['memo', 'void'] as const
export type CreditNoticeKind = (typeof creditNoticeKinds)[number]

export interface CreditMemoFacts {
  kind: CreditNoticeKind
  language: Language
  business: string
  client: string
  location: string
  number: string
  issuedOn: string
  invoice: string
  invoiceDate: string
  totalCents: Cents
  memo?: string
  voidReason?: string
  lines: { description: string; unit: string; quantity: Thousandths; reason: CreditReason; amountCents: Cents }[]
  /** What the invoice owes now. */
  invoiceOwedCents: Cents
  /** The client's credit, in all. */
  creditCents: Cents
}

const words = {
  en: {
    locale: 'en-US',
    reasons: { short: 'short', damaged: 'damaged', refused: 'refused', price: 'price corrected' },
    memoSubject: (number: string, amount: string, business: string) => `Credit memo ${number}: ${amount} · ${business}`,
    voidSubject: (number: string, business: string) => `Credit memo ${number} voided · ${business}`,
    issued: (business: string, amount: string, invoice: string, day: string, location: string) =>
      `${business} credited ${amount} on invoice ${invoice} of ${day} (${location}).`,
    note: (text: string) => `Note: ${text}`,
    total: (amount: string) => `Total credit: ${amount}`,
    owed: (invoice: string, amount: string) => `Invoice ${invoice} now owes ${amount}.`,
    paid: (invoice: string) => `Invoice ${invoice} is paid in full.`,
    credit: (amount: string) => `Your credit with us: ${amount}.`,
    voided: (number: string, amount: string, invoice: string) => `Credit memo ${number} for ${amount} on invoice ${invoice} has been voided.`,
    because: (reason: string) => `Reason: ${reason}`,
    why: (client: string) => `You receive this as a billing contact of ${client}.`,
  },
  es: {
    locale: 'es-US',
    reasons: { short: 'faltante', damaged: 'dañado', refused: 'rechazado', price: 'precio corregido' },
    memoSubject: (number: string, amount: string, business: string) => `Nota de crédito ${number}: ${amount} · ${business}`,
    voidSubject: (number: string, business: string) => `Nota de crédito ${number} anulada · ${business}`,
    issued: (business: string, amount: string, invoice: string, day: string, location: string) =>
      `${business} le acreditó ${amount} en la factura ${invoice} del ${day} (${location}).`,
    note: (text: string) => `Nota: ${text}`,
    total: (amount: string) => `Crédito total: ${amount}`,
    owed: (invoice: string, amount: string) => `La factura ${invoice} ahora adeuda ${amount}.`,
    paid: (invoice: string) => `La factura ${invoice} está pagada por completo.`,
    credit: (amount: string) => `Su saldo a favor: ${amount}.`,
    voided: (number: string, amount: string, invoice: string) => `La nota de crédito ${number} por ${amount} en la factura ${invoice} ha sido anulada.`,
    because: (reason: string) => `Motivo: ${reason}`,
    why: (client: string) => `Lo recibe como contacto de facturación de ${client}.`,
  },
} as const

const money = (cents: Cents, locale: string) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(cents / 100)
const dated = (date: string, locale: string) => new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
const counted = (quantity: Thousandths, locale: string) => new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(quantity / 1000)

/** The email: its subject (as title), its text and why it came. No button: nothing to open. */
export function creditMemoEmail(facts: CreditMemoFacts): { title: string; body: string; open: string; why: string } {
  const said = words[facts.language]
  const amount = money(facts.totalCents, said.locale)
  const standing = [
    facts.invoiceOwedCents > 0 ? said.owed(facts.invoice, money(facts.invoiceOwedCents, said.locale)) : said.paid(facts.invoice),
    ...(facts.creditCents > 0 ? [said.credit(money(facts.creditCents, said.locale))] : []),
  ]
  if (facts.kind === 'void') {
    return {
      title: said.voidSubject(facts.number, facts.business),
      body: [said.voided(facts.number, amount, facts.invoice), ...(facts.voidReason ? [said.because(facts.voidReason)] : []), '', ...standing].join('\n'),
      open: '',
      why: said.why(facts.client),
    }
  }
  const lines = facts.lines.map(
    (line) => `${counted(line.quantity, said.locale)} × ${line.unit ? `${line.unit}, ` : ''}${line.description} (${said.reasons[line.reason]}): ${money(line.amountCents, said.locale)}`,
  )
  return {
    title: said.memoSubject(facts.number, amount, facts.business),
    body: [
      said.issued(facts.business, amount, facts.invoice, dated(facts.invoiceDate, said.locale), facts.location),
      '',
      ...lines,
      said.total(amount),
      ...(facts.memo ? ['', said.note(facts.memo)] : []),
      '',
      ...standing,
    ].join('\n'),
    open: '',
    why: said.why(facts.client),
  }
}
