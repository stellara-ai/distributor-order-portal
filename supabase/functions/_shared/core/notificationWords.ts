/**
 * What a notification says, in its reader's language. The app's wording is here; a business may
 * word its own per event, channel and language (`notification_templates`), with the same
 * placeholders: {business}, {reference}, {location}, {date}, {invoice}, and {invoiceLine}
 * (" Invoice 33." in the reader's language, or nothing before the invoice exists).
 *
 * Pure, no I/O. The text is written once, when the notification is made, so every channel and
 * the in-app list show the same words.
 */

import type { Channel, Language, NotificationEvent } from './notifications.ts'

/** A case the event's words depend on: how a cancel request was answered, a delivery signed with problems. */
export type Variant = 'canceled' | 'kept' | 'exceptions'

export interface MessageFacts {
  business: string
  reference: string
  location: string
  /** The delivery day, ISO. */
  date: string
  invoice?: string
  variant?: Variant
}

export interface Template {
  event: NotificationEvent
  channel: Channel
  language: Language
  subject: string | null
  body: string
}

interface Words {
  subject: string
  body: string
}

type Wording = Record<NotificationEvent, Words> & Partial<Record<`${NotificationEvent}.${Variant}`, Words>>

const wording: Record<Language, Wording> = {
  en: {
    order_confirmed: { subject: 'Order {reference} confirmed', body: '{business} confirmed order {reference} for {date}.{invoiceLine}' },
    order_changed_by_office: { subject: 'Order {reference} changed', body: '{business} changed order {reference} for {date}. Open it to see what changed.' },
    delivery_moved: { subject: 'Order {reference} moved to {date}', body: '{business} moved the delivery of order {reference} to {date}.' },
    order_delivered: { subject: 'Order {reference} delivered', body: 'Order {reference} was delivered to {location}.{invoiceLine}' },
    cancel_answered: { subject: 'Order {reference} canceled', body: '{business} canceled order {reference}, as you asked.' },
    'cancel_answered.kept': { subject: 'Order {reference} not canceled', body: '{business} could not cancel order {reference}. It arrives {date}.' },
    order_new: { subject: 'New order {reference}', body: '{location} sent order {reference} for {date}.' },
    order_changed_by_chef: { subject: 'Order {reference} changed', body: '{location} changed order {reference} for {date}.' },
    cancel_requested: { subject: 'Cancel asked: order {reference}', body: '{location} asked to cancel order {reference} for {date}.' },
    order_not_invoiced: { subject: 'Order {reference} not invoiced', body: 'Order {reference} from {location} for {date} is past the cutoff and not invoiced.' },
    delivery_signed: { subject: 'Order {reference} signed', body: '{location} signed for order {reference}.' },
    'delivery_signed.exceptions': { subject: 'Order {reference} signed, with problems', body: '{location} signed for order {reference} and noted problems.' },
  },
  es: {
    order_confirmed: { subject: 'Pedido {reference} confirmado', body: '{business} confirmó el pedido {reference} para el {date}.{invoiceLine}' },
    order_changed_by_office: { subject: 'Pedido {reference} cambiado', body: '{business} cambió el pedido {reference} para el {date}. Ábralo para ver los cambios.' },
    delivery_moved: { subject: 'Pedido {reference} pasa al {date}', body: '{business} pasó la entrega del pedido {reference} al {date}.' },
    order_delivered: { subject: 'Pedido {reference} entregado', body: 'El pedido {reference} se entregó en {location}.{invoiceLine}' },
    cancel_answered: { subject: 'Pedido {reference} cancelado', body: '{business} canceló el pedido {reference}, como pidió.' },
    'cancel_answered.kept': { subject: 'Pedido {reference} no cancelado', body: '{business} no pudo cancelar el pedido {reference}. Llega el {date}.' },
    order_new: { subject: 'Pedido nuevo {reference}', body: '{location} envió el pedido {reference} para el {date}.' },
    order_changed_by_chef: { subject: 'Pedido {reference} cambiado', body: '{location} cambió el pedido {reference} para el {date}.' },
    cancel_requested: { subject: 'Piden cancelar el pedido {reference}', body: '{location} pidió cancelar el pedido {reference} del {date}.' },
    order_not_invoiced: { subject: 'Pedido {reference} sin factura', body: 'El pedido {reference} de {location} para el {date} pasó la hora límite sin factura.' },
    delivery_signed: { subject: 'Pedido {reference} firmado', body: '{location} firmó el pedido {reference}.' },
    'delivery_signed.exceptions': { subject: 'Pedido {reference} firmado con problemas', body: '{location} firmó el pedido {reference} y anotó problemas.' },
  },
}

const invoiceWord: Record<Language, string> = { en: 'Invoice', es: 'Factura' }

/** The words around every email. */
export const emailWords: Record<Language, { open: string; why: string }> = {
  en: { open: 'Open the order', why: 'Change what you are told about in the app’s settings.' },
  es: { open: 'Abrir el pedido', why: 'Cambie qué avisos recibe en los ajustes de la app.' },
}

/** A delivery day as a reader says it: "Fri, Nov 28", "vie, 28 nov". */
export function sayDate(date: string, language: Language): string {
  const day = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(day.getTime())) return date
  return new Intl.DateTimeFormat(language === 'es' ? 'es-US' : 'en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(day)
}

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole)

/** The subject (a title in the list and on a phone) and the text, in the reader's language. */
export function wordsFor(event: NotificationEvent, channel: Channel, language: Language, facts: MessageFacts, templates: readonly Template[] = []): { title: string; body: string } {
  const own = templates.find((template) => template.event === event && template.channel === channel && template.language === language)
  const app = (facts.variant && wording[language][`${event}.${facts.variant}`]) || wording[language][event]
  const values = {
    business: facts.business,
    reference: facts.reference,
    location: facts.location,
    date: sayDate(facts.date, language),
    invoice: facts.invoice ?? '',
    invoiceLine: facts.invoice ? ` ${invoiceWord[language]} ${facts.invoice}.` : '',
  }
  return { title: fill(own?.subject ?? app.subject, values).trim(), body: fill(own?.body ?? app.body, values).trim() }
}
