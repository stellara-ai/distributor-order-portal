/**
 * What a payment receipt says to the client's billing contacts (payments-spec.md, section 9), and the
 * short correction when a receipted payment is reversed, in English or Spanish (formal). Pure, no I/O.
 */
import type { Cents } from './money.ts'
import type { PaymentMethod } from './payments.ts'
import type { Language } from './statementEmail.ts'

export const receiptKinds = ['receipt', 'correction'] as const
export type ReceiptKind = (typeof receiptKinds)[number]

export interface ReceiptFacts {
  kind: ReceiptKind
  language: Language
  business: string
  client: string
  receivedOn: string
  amountCents: Cents
  method: PaymentMethod
  reference?: string
  /** The invoices it paid, by number, oldest first. */
  invoices: string[]
  /** What of it is kept as the client's credit. */
  creditCents: Cents
  /** What the client still owes, after it (or after its reversal). */
  owedCents: Cents
  /** Why it was reversed, for a correction. */
  reversal?: 'bounced' | 'mistake'
}

const words = {
  en: {
    locale: 'en-US',
    methods: { check: 'check', bank_transfer: 'bank transfer', zelle: 'Zelle', cash: 'cash', card: 'card', other: 'payment' },
    receiptSubject: (amount: string, business: string) => `Payment received: ${amount} · ${business}`,
    correctionSubject: (amount: string, business: string) => `Payment reversed: ${amount} · ${business}`,
    received: (business: string, amount: string, day: string, how: string) => `${business} received your payment of ${amount} on ${day} (${how}).`,
    applied: (numbers: string) => `Applied to invoices ${numbers}.`,
    appliedOne: (number: string) => `Applied to invoice ${number}.`,
    credit: (amount: string) => `Kept as credit: ${amount}.`,
    reversed: (amount: string, day: string, how: string) => `Your payment of ${amount} received on ${day} (${how}) has been reversed.`,
    bounced: 'The check was returned unpaid.',
    mistake: 'It was recorded by mistake.',
    owedAgain: 'The invoices it paid are owed again.',
    owed: (amount: string) => `Still owed: ${amount}.`,
    nothingOwed: 'Nothing else is owed.',
    why: (client: string) => `You receive this as a billing contact of ${client}.`,
  },
  es: {
    locale: 'es-US',
    methods: { check: 'cheque', bank_transfer: 'transferencia bancaria', zelle: 'Zelle', cash: 'efectivo', card: 'tarjeta', other: 'pago' },
    receiptSubject: (amount: string, business: string) => `Pago recibido: ${amount} · ${business}`,
    correctionSubject: (amount: string, business: string) => `Pago revertido: ${amount} · ${business}`,
    received: (business: string, amount: string, day: string, how: string) => `${business} recibió su pago de ${amount} el ${day} (${how}).`,
    applied: (numbers: string) => `Aplicado a las facturas ${numbers}.`,
    appliedOne: (number: string) => `Aplicado a la factura ${number}.`,
    credit: (amount: string) => `Queda como saldo a favor: ${amount}.`,
    reversed: (amount: string, day: string, how: string) => `Su pago de ${amount} recibido el ${day} (${how}) ha sido revertido.`,
    bounced: 'El cheque fue devuelto sin pagar.',
    mistake: 'Se registró por error.',
    owedAgain: 'Las facturas que pagaba vuelven a adeudarse.',
    owed: (amount: string) => `Aún adeuda: ${amount}.`,
    nothingOwed: 'No adeuda nada más.',
    why: (client: string) => `Lo recibe como contacto de facturación de ${client}.`,
  },
} as const

const money = (cents: Cents, locale: string) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(cents / 100)
const dated = (date: string, locale: string) => new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

/** The email: its subject (as title), its text and why it came. No button: nothing to open. */
export function receiptEmail(facts: ReceiptFacts): { title: string; body: string; open: string; why: string } {
  const said = words[facts.language]
  const amount = money(facts.amountCents, said.locale)
  const day = dated(facts.receivedOn, said.locale)
  const how = facts.reference ? `${said.methods[facts.method]} ${facts.reference}` : said.methods[facts.method]
  const owed = facts.owedCents > 0 ? said.owed(money(facts.owedCents, said.locale)) : said.nothingOwed
  const lines =
    facts.kind === 'receipt'
      ? [
          said.received(facts.business, amount, day, how),
          ...(facts.invoices.length === 1 ? [said.appliedOne(facts.invoices[0] as string)] : facts.invoices.length > 1 ? [said.applied(facts.invoices.join(', '))] : []),
          ...(facts.creditCents > 0 ? [said.credit(money(facts.creditCents, said.locale))] : []),
          '',
          owed,
        ]
      : [said.reversed(amount, day, how), ...(facts.reversal ? [said[facts.reversal]] : []), ...(facts.invoices.length > 0 ? [said.owedAgain] : []), '', owed]
  return {
    title: facts.kind === 'receipt' ? said.receiptSubject(amount, facts.business) : said.correctionSubject(amount, facts.business),
    body: lines.join('\n'),
    open: '',
    why: said.why(facts.client),
  }
}
