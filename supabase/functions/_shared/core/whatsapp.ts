/**
 * What a WhatsApp notice says. A business may start a WhatsApp only with a template Meta approved
 * for its account, so each event has one fixed text with numbered blanks, and the app fills the
 * blanks. Meta refuses a blank holding a line break, a tab or more than four spaces in a row, and
 * a message longer than 1,024 characters: the items go on one line, and an order too long for that
 * is not sent this way (it goes as a PDF once that template exists).
 *
 * Pure, no I/O. Shared by the worker that makes the notices and the screen that offers the way.
 */

import { sayQuantity } from './money.ts'
import { sayDate } from './notificationWords.ts'
import type { MessageFacts } from './notificationWords.ts'
import { type Language, type NotificationEvent, orderEventOf, type TruckLine } from './notifications.ts'
import type { OrderEvent } from './events.ts'

/** A template as Meta keeps it: its name, the languages approved, and its text with {{1}}, {{2}}… */
interface TemplateText {
  name: string
  /** The languages Meta approved, the first one used for a reader whose own is not approved yet. */
  languages: readonly [Language, ...Language[]]
  body: Record<Language, string>
  /** Its blanks, in order, from the order's facts. */
  blanks: (facts: MessageFacts, language: Language) => string[]
  /** Whether it ends in a button that opens the reader's page of the order. */
  button: boolean
}

/** The longest message Meta sends: the fixed text and the filled blanks together. */
export const WHATSAPP_LIMIT = 1024

/** A blank as Meta takes it: one line, no tab, at most four spaces in a row. */
export const oneLine = (text: string): string =>
  text
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {5,}/g, '    ')
    .trim()

const noteWord: Record<Language, string> = { en: 'Note', es: 'Nota' }

/** What goes on the truck, on one line: "6 Case Roma tomatoes · 2 Sack Yellow onions · Note: Back door". */
export function itemsLine(lines: readonly TruckLine[], note: string | undefined, language: Language): string {
  const items = lines.filter((line) => line.quantity > 0).map((line) => oneLine(`${sayQuantity(line.quantity)} ${line.unit[language]} ${line.name[language]}`))
  const said = note && oneLine(note) ? [...items, `${noteWord[language]}: ${oneLine(note)}`] : items
  return said.join(' · ')
}

/** Meta's approved templates, by the event they tell of. An event without one is not sent on WhatsApp. */
const templates: Partial<Record<NotificationEvent, TemplateText>> = {
  driver_order_new: {
    name: 'driver_order_new',
    languages: ['en'],
    body: {
      en: 'New order {{1}} - {{2}} - delivery {{3}}\n\nItems: {{4}}\n\nTap See the load below to see it in the app.',
      es: 'Pedido nuevo {{1}} - {{2}} - entrega {{3}}\n\nProductos: {{4}}\n\nToque Ver la carga abajo para verla en la app.',
    },
    blanks: (facts, language) => [facts.reference, facts.location, sayDate(facts.date, language), itemsLine(facts.lines ?? [], facts.note, language)].map(oneLine),
    button: true,
  },
}

/** Whether WhatsApp can carry this event: Meta approved its template. */
export const whatsappReady = (event: NotificationEvent): boolean => templates[event] !== undefined

/** Whether WhatsApp can carry any of these notices of a step: what a person's choice for it covers. */
export const whatsappReadyFor = (orderEvent: OrderEvent, events: readonly NotificationEvent[]): boolean =>
  events.some((event) => orderEventOf(event) === orderEvent && whatsappReady(event))

/** One WhatsApp notice, as the sender passes it on. */
export interface WhatsAppMessage {
  template: string
  language: Language
  /** The blanks, in order; the button's part of the link last, when it has one. */
  params: string[]
  /** The message as the reader sees it, for the records. */
  text: string
}

export type WhatsAppResult = { message: WhatsAppMessage } | { tooLong: true } | { none: true }

/**
 * The event's WhatsApp notice for a reader, or why there is none: no template for the event, or
 * too long for one message. `link` is the reader's page of the order on the business's address;
 * the button carries what follows the address.
 */
export function whatsappMessageOf(event: NotificationEvent, language: Language, facts: MessageFacts, link: string | undefined): WhatsAppResult {
  const template = templates[event]
  if (!template) return { none: true }
  const said = template.languages.includes(language) ? language : template.languages[0]
  const blanks = template.blanks(facts, said)
  const text = template.body[said].replace(/\{\{(\d+)\}\}/g, (whole: string, number: string) => blanks[Number(number) - 1] ?? whole)
  if (text.length > WHATSAPP_LIMIT) return { tooLong: true }
  const params = template.button ? [...blanks, buttonPart(link)] : blanks
  return { message: { template: template.name, language: said, params, text } }
}

/** What the button adds to the business's address: the page's path and query. The app's home without a link. */
function buttonPart(link: string | undefined): string {
  if (!link) return ''
  const url = new URL(link)
  return `${url.pathname}${url.search}`.replace(/^\//, '')
}
