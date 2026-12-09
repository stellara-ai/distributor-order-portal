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
import { sayChanges, sayDate } from './notificationWords.ts'
import type { MessageFacts, Variant } from './notificationWords.ts'
import { type Language, type NotificationEvent, orderEventOf, type TruckChange, type TruckLine } from './notifications.ts'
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
/** What a changed order's blank says when what changed is not known: Meta refuses an empty blank. */
const changesUnknown: Record<Language, string> = { en: 'see the app', es: 'vea la app' }

/** What changed on the truck, on one line: "Roma tomatoes: 6 → 8 · − Cilantro". */
export function changesLine(changes: readonly TruckChange[] | undefined, language: Language): string {
  const said = oneLine(sayChanges(changes ?? [], language).split('\n').join(' · '))
  return said || changesUnknown[language]
}

const driverBody = (en: string, es: string): Record<Language, string> => ({
  en: `${en}\n\nTap See the load below to see it in the app.`,
  es: `${es}\n\nToque Ver la carga abajo para verla en la app.`,
})
const customerBody = (en: string, es: string): Record<Language, string> => ({
  en: `${en}\n\nTap See the order below to open it in the app.`,
  es: `${es}\n\nToque Ver el pedido abajo para abrirlo en la app.`,
})

/** What goes on the truck, on one line: "6 Case Roma tomatoes · 2 Sack Yellow onions · Note: Back door". */
export function itemsLine(lines: readonly TruckLine[], note: string | undefined, language: Language): string {
  const items = lines.filter((line) => line.quantity > 0).map((line) => oneLine(`${sayQuantity(line.quantity)} ${line.unit[language]} ${line.name[language]}`))
  const said = note && oneLine(note) ? [...items, `${noteWord[language]}: ${oneLine(note)}`] : items
  return said.join(' · ')
}

/**
 * Meta's approved templates, by the event they tell of, or by the event and its variant
 * ("cancel_answered.kept") where the variant says something else. An event without one is not
 * sent on WhatsApp.
 */
const templates: Partial<Record<NotificationEvent | `${NotificationEvent}.${Variant}`, TemplateText>> = {
  driver_order_new: {
    name: 'driver_order_new',
    languages: ['en', 'es'],
    body: driverBody('New order {{1}} - {{2}} - delivery {{3}}\n\nItems: {{4}}', 'Pedido nuevo {{1}} - {{2}} - entrega {{3}}\n\nProductos: {{4}}'),
    blanks: (facts, language) => [facts.reference, facts.location, sayDate(facts.date, language), itemsLine(facts.lines ?? [], facts.note, language)].map(oneLine),
    button: true,
  },
  driver_order_changed: {
    name: 'driver_order_changed',
    languages: ['en', 'es'],
    body: driverBody(
      'Order {{1}} changed - {{2}} - delivery {{3}}\n\nChanged: {{4}}\n\nNow: {{5}}',
      'Pedido {{1}} cambiado - {{2}} - entrega {{3}}\n\nCambios: {{4}}\n\nAhora: {{5}}',
    ),
    blanks: (facts, language) =>
      [facts.reference, facts.location, sayDate(facts.date, language), changesLine(facts.changes, language), itemsLine(facts.lines ?? [], facts.note, language)].map(oneLine),
    button: true,
  },
  driver_order_canceled: {
    name: 'driver_order_canceled',
    languages: ['en', 'es'],
    body: driverBody('Order {{1}} for {{2}} on {{3}} was canceled. Leave it off the truck.', 'El pedido {{1}} de {{2}} para el {{3}} se canceló. No lo cargue.'),
    blanks: (facts, language) => [facts.reference, facts.location, sayDate(facts.date, language)].map(oneLine),
    button: true,
  },
  driver_delivery_moved: {
    name: 'driver_delivery_moved',
    languages: ['en', 'es'],
    body: driverBody('Order {{1}} for {{2}} moved from {{3}} to {{4}}.', 'El pedido {{1}} de {{2}} pasó del {{3}} al {{4}}.'),
    blanks: (facts, language) =>
      [facts.reference, facts.location, facts.previousDate ? sayDate(facts.previousDate, language) : '-', sayDate(facts.date, language)].map(oneLine),
    button: true,
  },
  order_canceled_by_office: {
    name: 'order_canceled_by_office',
    languages: ['en', 'es'],
    body: customerBody('Your order {{1}} for {{2}} was canceled by {{3}}.', 'Su pedido {{1}} para el {{2}} fue cancelado por {{3}}.'),
    blanks: (facts, language) => [facts.reference, sayDate(facts.date, language), facts.business].map(oneLine),
    button: true,
  },
  driver_delivery_late: {
    name: 'driver_delivery_late',
    languages: ['en', 'es'],
    body: driverBody('Order {{1}} for {{2}} on {{3}} is not marked delivered.', 'El pedido {{1}} de {{2}} para el {{3}} no está marcado como entregado.'),
    blanks: (facts, language) => [facts.reference, facts.location, sayDate(facts.date, language)].map(oneLine),
    button: true,
  },
  cancel_answered: {
    name: 'cancel_answered',
    languages: ['en', 'es'],
    body: customerBody('Your order {{1}} for {{2}} was canceled, as you asked.', 'Su pedido {{1}} para el {{2}} se canceló, como pidió.'),
    blanks: (facts, language) => [facts.reference, sayDate(facts.date, language)].map(oneLine),
    button: true,
  },
  'cancel_answered.kept': {
    name: 'cancel_answered_kept',
    languages: ['en', 'es'],
    body: customerBody('Your order {{1}} could not be canceled. It still arrives {{2}}.', 'Su pedido {{1}} no se pudo cancelar. Sigue llegando el {{2}}.'),
    blanks: (facts, language) => [facts.reference, sayDate(facts.date, language)].map(oneLine),
    button: true,
  },
  order_changed_by_office: {
    name: 'order_changed_by_office',
    languages: ['en', 'es'],
    body: customerBody('Your order {{1}} for {{2}} was changed by {{3}}. Open it to see what changed.', 'Su pedido {{1}} para el {{2}} fue cambiado por {{3}}. Ábralo para ver los cambios.'),
    blanks: (facts, language) => [facts.reference, sayDate(facts.date, language), facts.business].map(oneLine),
    button: true,
  },
  delivery_moved: {
    name: 'delivery_moved',
    languages: ['en', 'es'],
    body: customerBody('Your order {{1}} from {{2}} now arrives {{3}}.', 'Su pedido {{1}} de {{2}} ahora llega el {{3}}.'),
    blanks: (facts, language) => [facts.reference, facts.business, sayDate(facts.date, language)].map(oneLine),
    button: true,
  },
}

/** The names of the templates the app sends, as Meta keeps them: each is listed in docs/votel/whatsapp-templates.md. */
export const templateNames = (): string[] => Object.values(templates).map((template) => template.name)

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
  const template = (facts.variant && templates[`${event}.${facts.variant}`]) || templates[event]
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
