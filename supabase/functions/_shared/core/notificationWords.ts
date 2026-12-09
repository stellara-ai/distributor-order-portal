/**
 * What a notification says, in its reader's language. The app's wording is here; a business may
 * word its own per event, channel and language (`notification_templates`), with the same
 * placeholders: {business}, {reference}, {location}, {date}, {time} (a favorite's), {invoice}, and {invoiceLine}
 * (" Invoice 33." in the reader's language, or nothing before the invoice exists); for drivers
 * also {lines} (one line each: "3 Case · Roma tomatoes", never a price), {noteLine} (the chef's
 * note, or nothing), {previousDate} (the day an order moved from) and {changesLine} (what changed
 * since drivers were last told, a line each, ending in a line break; nothing when not known), and
 * {reasonLine} (" Reason: out of stock." when the business gave one), and {by} (whose device an invoice
 * was signed on, in someone else's name). The team's and the account's: {person} (whom it is about),
 * {role} (a role's name) and {key} (which key of the account).
 *
 * Pure, no I/O. The text is written once, when the notification is made, so every channel and
 * the in-app list show the same words.
 */

import { sayQuantity } from './money.ts'
import type { Channel, CustomerAskedEvent, Language, NotificationEvent, TruckChange, TruckLine } from './notifications.ts'

/**
 * A case the event's words depend on: how a cancel request was answered, a delivery signed with
 * problems, an invoice signed on the signer's own device, or told to the location's other people.
 */
export type Variant = 'canceled' | 'kept' | 'exceptions' | 'replaced' | 'revised' | 'self' | 'attached' | 'others' | 'removed' | 'gone' | 'person' | 'no_day' | 'late' | 'unanswered'

export interface MessageFacts {
  business: string
  reference: string
  location: string
  /** The delivery day, ISO. */
  date: string
  invoice?: string
  variant?: Variant
  /** What goes on the truck, for drivers. */
  lines?: readonly TruckLine[]
  /** The chef's note on the order. */
  note?: string
  /** The day a moved order was for, ISO. */
  previousDate?: string
  /** Why the business canceled the order or corrected its invoice, as it wrote it. */
  reason?: string
  /** The voided invoice a new one replaces. */
  replaces?: string
  /** For drivers: what changed on the truck since they were last told. */
  changes?: readonly TruckChange[]
  /** A favorite's name, as its location keeps it. */
  favorite?: string
  /** A favorite's time, "HH:MM". */
  time?: string
  /** Whose device an invoice was signed on, in someone else's name. */
  by?: string
  /** The name it was signed in. */
  signer?: string
  /** The team's: whom it is about. */
  person?: string
  /** The team's: a role's name, in each language (a ready-made role has one per language). */
  role?: Readonly<Record<Language, string>>
  /** The account's: which of its keys. */
  key?: Readonly<Record<Language, string>>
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
    order_canceled_by_office: { subject: 'Order {reference} canceled', body: '{business} canceled order {reference} for {date}.{reasonLine}' },
    invoice_corrected: { subject: 'Invoice {invoice} corrected · order {reference}', body: '{business} corrected the invoice for order {reference}: invoice {invoice}.{reasonLine}' },
    'invoice_corrected.replaced': { subject: 'Invoice {replaces} replaced by {invoice} · order {reference}', body: '{business} voided invoice {replaces} for order {reference} and issued invoice {invoice} in its place.{reasonLine}' },
    'invoice_corrected.revised': { subject: 'Invoice {invoice} revised · order {reference}', body: '{business} revised invoice {invoice} for order {reference}.{reasonLine}' },
    'cancel_answered.kept': { subject: 'Order {reference} not canceled', body: '{business} could not cancel order {reference}. It arrives {date}.' },
    order_new: { subject: 'New order {reference}', body: '{location} sent order {reference} for {date}.' },
    order_changed_by_chef: { subject: 'Order {reference} changed', body: '{location} changed order {reference} for {date}.' },
    cancel_requested: { subject: 'Cancel asked: order {reference}', body: '{location} asked to cancel order {reference} for {date}.' },
    order_not_invoiced: { subject: 'Order {reference} not invoiced', body: 'Order {reference} from {location} for {date} is past the cutoff and not invoiced.' },
    delivery_signed: { subject: 'Order {reference} signed', body: '{location} signed for order {reference}.' },
    invoice_issued: { subject: 'Invoice {invoice} · order {reference}', body: 'Order {reference} from {location} for {date}: invoice {invoice}.' },
    'delivery_signed.exceptions': { subject: 'Order {reference} signed, with problems', body: '{location} signed for order {reference} and noted problems.' },
    driver_order_new: { subject: 'New order {reference} · {location} · {date}', body: '{location}, {date}:\n{lines}{noteLine}' },
    driver_order_changed: { subject: 'Order {reference} changed · {location}', body: '{location}, {date}.\n{changesLine}Now:\n{lines}{noteLine}' },
    driver_order_canceled: { subject: 'Order {reference} canceled', body: 'Order {reference} for {location} on {date} was canceled. Leave it off the truck.' },
    driver_delivery_moved: { subject: 'Order {reference} moved to {date}', body: 'Order {reference} for {location} moved from {previousDate} to {date}.' },
    order_reminder: { subject: 'Time to order · {location}', body: 'No order yet today from {location}. Your usual is a tap away.' },
    favorite_ready: { subject: '{favorite} is ready to send', body: '{favorite} for {location} is ready. Check it and send it.' },
    favorite_auto_on: { subject: '{favorite} now sends on its own', body: '{by} set {favorite} for {location} to send on its own on its days at {time}. If you already have an order for that day, we ask you first. You can stop it in the app.' },
    favorite_heads_up: { subject: '{favorite} sends at {time}', body: '{favorite} for {location} sends on its own at {time}, for delivery {date}. To stop it, open the app.' },
    favorite_held: { subject: 'Send {favorite} too?', body: 'We noticed {location} already has order {reference} for {date}, so {favorite} was not sent. Send it too? We wait until ordering closes.' },
    'favorite_held.gone': { subject: '{favorite} not sent yet', body: 'Some products in {favorite} for {location} are no longer sold, so it was not sent. Check it and send it, or not. We wait until ordering closes.' },
    'favorite_held.person': { subject: '{favorite} not sent yet', body: '{by}, who set {favorite} for {location} to send on its own, can no longer order there, so it was not sent. Send it yourself? We wait until ordering closes.' },
    favorite_not_sent: { subject: '{favorite} was not sent', body: '{favorite} for {location} was not sent for {date}.' },
    'favorite_not_sent.no_day': { subject: '{favorite} was not sent', body: '{favorite} for {location} was not sent today: {business} has no delivery day open to order for.' },
    'favorite_not_sent.late': { subject: '{favorite} was not sent', body: '{favorite} for {location} was not sent: ordering for {date} had already closed.' },
    'favorite_not_sent.unanswered': { subject: '{favorite} was not sent', body: '{favorite} for {location} was not sent for {date}: ordering closed with no answer.' },
    signed_for_you: { subject: 'Invoice {invoice} signed in your name · order {reference}', body: 'Invoice {invoice} for order {reference} ({location}) was signed in your name on {by}’s device. Open it to see the signature. If it was not you, tell {business}.' },
    'signed_for_you.attached': { subject: 'Invoice {invoice} signed in your name · order {reference}', body: 'Invoice {invoice} for order {reference} ({location}) was signed in your name on {by}’s device. The signed invoice is attached. If it was not you, tell {business}.' },
    'signed_for_you.self': { subject: 'You signed invoice {invoice} · order {reference}', body: 'You signed invoice {invoice} for order {reference} ({location}). Open it to see your signature. If it was not you, tell {business}.' },
    'signed_for_you.others': { subject: 'Invoice {invoice} signed by {signer} · order {reference}', body: 'Invoice {invoice} for order {reference} ({location}) was signed by {signer} on {by}’s device. Open it to see the signature. If something is wrong, tell {business}.' },
    order_kept: { subject: 'Order {reference} kept', body: 'The request to cancel order {reference} for {location} was declined. It goes out {date}.' },
    invoice_taken_back: { subject: 'Invoice taken back · order {reference}', body: 'The invoice for order {reference} ({location}) was taken back. The order is open again.' },
    payment_recorded: { subject: 'Payment on invoice {invoice}', body: 'A payment was put on invoice {invoice} for order {reference} ({location}).' },
    payment_reversed: { subject: 'Payment taken off invoice {invoice}', body: 'A payment was taken off invoice {invoice} for order {reference} ({location}).' },
    credit_changed: { subject: 'Credit memo on invoice {invoice}', body: 'A credit memo was issued on invoice {invoice} for order {reference} ({location}).' },
    credit_voided: { subject: 'Credit memo voided · invoice {invoice}', body: 'A credit memo on invoice {invoice} for order {reference} ({location}) was voided.' },
    cancel_withdrawn: { subject: 'Cancel withdrawn: order {reference}', body: '{location} no longer asks to cancel order {reference}. It goes out {date}.' },
    invoice_voided: { subject: 'Invoice {invoice} voided · order {reference}', body: 'Invoice {invoice} for order {reference} ({location}) was voided and not replaced yet.{reasonLine}' },
    colleague_ordered: { subject: 'Order {reference} sent · {location}', body: 'Order {reference} for {location} was sent for {date}.' },
    colleague_changed: { subject: 'Order {reference} changed · {location}', body: 'Order {reference} for {location} on {date} was changed.' },
    colleague_cancel_asked: { subject: 'Cancel asked · order {reference}', body: 'A cancel was asked for order {reference} ({location}, {date}).' },
    customer_invoice_taken_back: { subject: 'Invoice taken back · order {reference}', body: '{business} took back the invoice for order {reference}. The order can change again.' },
    customer_payment: { subject: 'Payment received · invoice {invoice}', body: '{business} put a payment on invoice {invoice} for order {reference}.' },
    customer_payment_taken_off: { subject: 'Payment taken off · invoice {invoice}', body: '{business} took a payment off invoice {invoice} for order {reference}.' },
    customer_credit: { subject: 'Credit · invoice {invoice}', body: '{business} issued a credit memo on invoice {invoice} for order {reference}.' },
    customer_credit_voided: { subject: 'Credit voided · invoice {invoice}', body: '{business} voided a credit memo on invoice {invoice} for order {reference}.' },
    colleague_cancel_withdrawn: { subject: 'Cancel withdrawn · order {reference}', body: 'The request to cancel order {reference} ({location}, {date}) was withdrawn.' },
    customer_invoice_voided: { subject: 'Invoice {invoice} voided · order {reference}', body: '{business} voided invoice {invoice} for order {reference}.{reasonLine}' },
    delivery_late: { subject: 'Order {reference} not delivered', body: 'Order {reference} for {location} on {date} is not marked delivered.' },
    driver_delivery_late: { subject: 'Order {reference} not delivered', body: 'Order {reference} for {location} on {date} is not marked delivered.' },
    customer_delivery_late: { subject: 'Order {reference} not delivered yet', body: 'Order {reference} for {date} has not been delivered yet.' },
    payment_overdue: { subject: 'Invoice {invoice} overdue', body: 'Invoice {invoice} for order {reference} ({location}) is past due and still owed.' },
    payment_still_overdue: { subject: 'Invoice {invoice} still overdue', body: 'Invoice {invoice} for order {reference} ({location}) is still past due and owed.' },
    customer_payment_overdue: { subject: 'Invoice {invoice} is past due', body: 'Invoice {invoice} from {business} for order {reference} ({location}) is past due. If it is already paid, please disregard this message.' },
    team_member_added: { subject: '{person} joined the team', body: '{person} was added to the {business} team as {role}.' },
    team_member_removed: { subject: '{person} left the team', body: '{person} was removed from the {business} team.' },
    role_changed: { subject: 'Role {role} saved', body: 'The role {role} was saved. What its people may do may have changed.' },
    'role_changed.removed': { subject: 'Role {role} removed', body: 'The role {role} was removed.' },
    person_role_changed: { subject: '{person} is now {role}', body: 'The role of {person} is now {role}.' },
    account_key_changed: { subject: '{key} added', body: 'The {key} for {business} was added.' },
    'account_key_changed.replaced': { subject: '{key} replaced', body: 'The {key} for {business} was replaced.' },
    messaging_changed: { subject: 'Messaging setup changed', body: 'How {business} sends email and texts was changed.' },
    customer_payment_still_overdue: { subject: 'Invoice {invoice} is still past due', body: 'Invoice {invoice} from {business} for order {reference} ({location}) is still past due. If it is already paid, please disregard this message.' },
  },
  es: {
    order_confirmed: { subject: 'Pedido {reference} confirmado', body: '{business} confirmó el pedido {reference} para el {date}.{invoiceLine}' },
    order_changed_by_office: { subject: 'Pedido {reference} cambiado', body: '{business} cambió el pedido {reference} para el {date}. Ábralo para ver los cambios.' },
    delivery_moved: { subject: 'Pedido {reference} pasa al {date}', body: '{business} pasó la entrega del pedido {reference} al {date}.' },
    order_delivered: { subject: 'Pedido {reference} entregado', body: 'El pedido {reference} se entregó en {location}.{invoiceLine}' },
    cancel_answered: { subject: 'Pedido {reference} cancelado', body: '{business} canceló el pedido {reference}, como pidió.' },
    order_canceled_by_office: { subject: 'Pedido {reference} cancelado', body: '{business} canceló el pedido {reference} para el {date}.{reasonLine}' },
    invoice_corrected: { subject: 'Factura {invoice} corregida · pedido {reference}', body: '{business} corrigió la factura del pedido {reference}: factura {invoice}.{reasonLine}' },
    'invoice_corrected.replaced': { subject: 'Factura {replaces} reemplazada por la {invoice} · pedido {reference}', body: '{business} anuló la factura {replaces} del pedido {reference} y emitió la factura {invoice} en su lugar.{reasonLine}' },
    'invoice_corrected.revised': { subject: 'Factura {invoice} revisada · pedido {reference}', body: '{business} revisó la factura {invoice} del pedido {reference}.{reasonLine}' },
    'cancel_answered.kept': { subject: 'Pedido {reference} no cancelado', body: '{business} no pudo cancelar el pedido {reference}. Llega el {date}.' },
    order_new: { subject: 'Pedido nuevo {reference}', body: '{location} envió el pedido {reference} para el {date}.' },
    order_changed_by_chef: { subject: 'Pedido {reference} cambiado', body: '{location} cambió el pedido {reference} para el {date}.' },
    cancel_requested: { subject: 'Piden cancelar el pedido {reference}', body: '{location} pidió cancelar el pedido {reference} del {date}.' },
    order_not_invoiced: { subject: 'Pedido {reference} sin factura', body: 'El pedido {reference} de {location} para el {date} pasó la hora límite sin factura.' },
    delivery_signed: { subject: 'Pedido {reference} firmado', body: '{location} firmó el pedido {reference}.' },
    invoice_issued: { subject: 'Factura {invoice} · pedido {reference}', body: 'Pedido {reference} de {location} para el {date}: factura {invoice}.' },
    'delivery_signed.exceptions': { subject: 'Pedido {reference} firmado con problemas', body: '{location} firmó el pedido {reference} y anotó problemas.' },
    driver_order_new: { subject: 'Pedido nuevo {reference} · {location} · {date}', body: '{location}, {date}:\n{lines}{noteLine}' },
    driver_order_changed: { subject: 'Pedido {reference} cambiado · {location}', body: '{location}, {date}.\n{changesLine}Ahora:\n{lines}{noteLine}' },
    driver_order_canceled: { subject: 'Pedido {reference} cancelado', body: 'El pedido {reference} de {location} para el {date} se canceló. No lo cargue.' },
    driver_delivery_moved: { subject: 'Pedido {reference} pasa al {date}', body: 'El pedido {reference} de {location} pasó del {previousDate} al {date}.' },
    order_reminder: { subject: 'Hora de pedir · {location}', body: '{location} aún no ha pedido hoy. Su pedido habitual está a un toque.' },
    favorite_ready: { subject: '{favorite} listo para enviar', body: '{favorite} para {location} está listo. Revíselo y envíelo.' },
    favorite_auto_on: { subject: '{favorite} ahora se envía solo', body: '{by} programó {favorite} para {location} para que se envíe solo en sus días a las {time}. Si ya tiene un pedido para ese día, le preguntamos antes. Puede detenerlo en la app.' },
    favorite_heads_up: { subject: '{favorite} se envía a las {time}', body: '{favorite} para {location} se envía solo a las {time}, para entregar el {date}. Para detenerlo, abra la app.' },
    favorite_held: { subject: '¿Enviar también {favorite}?', body: 'Vimos que {location} ya tiene el pedido {reference} para el {date}, así que {favorite} no se envió. ¿Lo envía también? Esperamos hasta el cierre de pedidos.' },
    'favorite_held.gone': { subject: '{favorite} aún sin enviar', body: 'Algunos productos de {favorite} para {location} ya no se venden, así que no se envió. Revíselo y envíelo, o no. Esperamos hasta el cierre de pedidos.' },
    'favorite_held.person': { subject: '{favorite} aún sin enviar', body: '{by}, quien programó {favorite} para {location}, ya no puede pedir allí, así que no se envió. ¿Lo envía usted? Esperamos hasta el cierre de pedidos.' },
    favorite_not_sent: { subject: '{favorite} no se envió', body: '{favorite} para {location} no se envió para el {date}.' },
    'favorite_not_sent.no_day': { subject: '{favorite} no se envió', body: '{favorite} para {location} no se envió hoy: {business} no tiene un día de entrega abierto para pedir.' },
    'favorite_not_sent.late': { subject: '{favorite} no se envió', body: '{favorite} para {location} no se envió: los pedidos para el {date} ya habían cerrado.' },
    'favorite_not_sent.unanswered': { subject: '{favorite} no se envió', body: '{favorite} para {location} no se envió para el {date}: los pedidos cerraron sin respuesta.' },
    signed_for_you: { subject: 'Factura {invoice} firmada a su nombre · pedido {reference}', body: 'La factura {invoice} del pedido {reference} ({location}) se firmó a su nombre en el equipo de {by}. Ábrala para ver la firma. Si no fue usted, avise a {business}.' },
    'signed_for_you.attached': { subject: 'Factura {invoice} firmada a su nombre · pedido {reference}', body: 'La factura {invoice} del pedido {reference} ({location}) se firmó a su nombre en el equipo de {by}. Va adjunta la factura firmada. Si no fue usted, avise a {business}.' },
    'signed_for_you.self': { subject: 'Usted firmó la factura {invoice} · pedido {reference}', body: 'Usted firmó la factura {invoice} del pedido {reference} ({location}). Ábrala para ver su firma. Si no fue usted, avise a {business}.' },
    'signed_for_you.others': { subject: 'Factura {invoice} firmada por {signer} · pedido {reference}', body: 'La factura {invoice} del pedido {reference} ({location}) la firmó {signer} en el equipo de {by}. Ábrala para ver la firma. Si algo no está bien, avise a {business}.' },
    order_kept: { subject: 'Pedido {reference} se mantiene', body: 'Se rechazó cancelar el pedido {reference} de {location}. Sale el {date}.' },
    invoice_taken_back: { subject: 'Factura retirada · pedido {reference}', body: 'Se retiró la factura del pedido {reference} ({location}). El pedido está abierto otra vez.' },
    payment_recorded: { subject: 'Pago en la factura {invoice}', body: 'Se aplicó un pago a la factura {invoice} del pedido {reference} ({location}).' },
    payment_reversed: { subject: 'Pago quitado de la factura {invoice}', body: 'Se quitó un pago de la factura {invoice} del pedido {reference} ({location}).' },
    credit_changed: { subject: 'Nota de crédito en la factura {invoice}', body: 'Se emitió una nota de crédito en la factura {invoice} del pedido {reference} ({location}).' },
    credit_voided: { subject: 'Nota de crédito anulada · factura {invoice}', body: 'Se anuló una nota de crédito de la factura {invoice} del pedido {reference} ({location}).' },
    cancel_withdrawn: { subject: 'Ya no piden cancelar el pedido {reference}', body: '{location} ya no pide cancelar el pedido {reference}. Sale el {date}.' },
    invoice_voided: { subject: 'Factura {invoice} anulada · pedido {reference}', body: 'La factura {invoice} del pedido {reference} ({location}) se anuló y aún no se reemplaza.{reasonLine}' },
    colleague_ordered: { subject: 'Pedido {reference} enviado · {location}', body: 'Se envió el pedido {reference} de {location} para el {date}.' },
    colleague_changed: { subject: 'Pedido {reference} cambiado · {location}', body: 'Se cambió el pedido {reference} de {location} del {date}.' },
    colleague_cancel_asked: { subject: 'Piden cancelar · pedido {reference}', body: 'Se pidió cancelar el pedido {reference} ({location}, {date}).' },
    customer_invoice_taken_back: { subject: 'Factura retirada · pedido {reference}', body: '{business} retiró la factura del pedido {reference}. El pedido puede cambiar otra vez.' },
    customer_payment: { subject: 'Pago recibido · factura {invoice}', body: '{business} aplicó un pago a la factura {invoice} del pedido {reference}.' },
    customer_payment_taken_off: { subject: 'Pago quitado · factura {invoice}', body: '{business} quitó un pago de la factura {invoice} del pedido {reference}.' },
    customer_credit: { subject: 'Crédito · factura {invoice}', body: '{business} emitió una nota de crédito en la factura {invoice} del pedido {reference}.' },
    customer_credit_voided: { subject: 'Crédito anulado · factura {invoice}', body: '{business} anuló una nota de crédito de la factura {invoice} del pedido {reference}.' },
    colleague_cancel_withdrawn: { subject: 'Ya no piden cancelar · pedido {reference}', body: 'Se retiró la solicitud de cancelar el pedido {reference} ({location}, {date}).' },
    customer_invoice_voided: { subject: 'Factura {invoice} anulada · pedido {reference}', body: '{business} anuló la factura {invoice} del pedido {reference}.{reasonLine}' },
    delivery_late: { subject: 'Pedido {reference} sin entregar', body: 'El pedido {reference} de {location} para el {date} no está marcado como entregado.' },
    driver_delivery_late: { subject: 'Pedido {reference} sin entregar', body: 'El pedido {reference} de {location} para el {date} no está marcado como entregado.' },
    customer_delivery_late: { subject: 'Pedido {reference} aún sin entregar', body: 'El pedido {reference} para el {date} aún no se ha entregado.' },
    payment_overdue: { subject: 'Factura {invoice} vencida', body: 'La factura {invoice} del pedido {reference} ({location}) está vencida y sin pagar.' },
    payment_still_overdue: { subject: 'Factura {invoice} sigue vencida', body: 'La factura {invoice} del pedido {reference} ({location}) sigue vencida y sin pagar.' },
    customer_payment_overdue: { subject: 'La factura {invoice} está vencida', body: 'La factura {invoice} de {business} del pedido {reference} ({location}) está vencida. Si ya la pagó, ignore este mensaje.' },
    team_member_added: { subject: '{person} se unió al equipo', body: '{person} se agregó al equipo de {business} como {role}.' },
    team_member_removed: { subject: '{person} salió del equipo', body: '{person} se quitó del equipo de {business}.' },
    role_changed: { subject: 'Rol {role} guardado', body: 'Se guardó el rol {role}. Lo que puede hacer su gente puede haber cambiado.' },
    'role_changed.removed': { subject: 'Rol {role} quitado', body: 'Se quitó el rol {role}.' },
    person_role_changed: { subject: '{person} ahora es {role}', body: 'El rol de {person} ahora es {role}.' },
    account_key_changed: { subject: 'Se agregó: {key}', body: 'Para {business} se agregó: {key}.' },
    'account_key_changed.replaced': { subject: 'Se reemplazó: {key}', body: 'Para {business} se reemplazó: {key}.' },
    messaging_changed: { subject: 'Cambió la configuración de mensajes', body: 'Cambió cómo {business} envía correos y textos.' },
    customer_payment_still_overdue: { subject: 'La factura {invoice} sigue vencida', body: 'La factura {invoice} de {business} del pedido {reference} ({location}) sigue vencida. Si ya la pagó, ignore este mensaje.' },
  },
}

const invoiceWord: Record<Language, string> = { en: 'Invoice', es: 'Factura' }
const changedWord: Record<Language, string> = { en: 'Changed', es: 'Cambios' }
const reasonWord: Record<Language, string> = { en: 'Reason', es: 'Motivo' }

/** What changed on the truck, a line each: "Roma tomatoes: 3 → 5", "+ 2 Case · Romaine hearts", "− Large eggs". */
export const sayChanges = (changes: readonly TruckChange[], language: Language): string =>
  changes
    .map((change) =>
      change.to === 0
        ? `− ${change.name[language]}`
        : change.from === 0
          ? `+ ${`${sayQuantity(change.to)} ${change.unit[language]}`.trim()} · ${change.name[language]}`
          : `${change.name[language]}: ${sayQuantity(change.from)} → ${sayQuantity(change.to)}`,
    )
    .join('\n')
const noteWord: Record<Language, string> = { en: 'Note', es: 'Nota' }

/** The truck's lines in the reader's language, one a line: "3 Case · Roma tomatoes". */
export const sayLines = (lines: readonly TruckLine[], language: Language): string =>
  lines
    .filter((line) => line.quantity > 0)
    .map((line) => `${sayQuantity(line.quantity)} ${line.unit[language]} · ${line.name[language]}`)
    .join('\n')

/** The button of an email that leads to ordering, not to an order. */
export const orderButtonWords: Record<Language, Record<CustomerAskedEvent, string>> = {
  en: { order_reminder: 'Order now', favorite_ready: 'Check and send', favorite_auto_on: 'Open', favorite_heads_up: 'Open', favorite_held: 'Answer', favorite_not_sent: 'Open' },
  es: { order_reminder: 'Pedir ahora', favorite_ready: 'Revisar y enviar', favorite_auto_on: 'Abrir', favorite_heads_up: 'Abrir', favorite_held: 'Responder', favorite_not_sent: 'Abrir' },
}

/** The button of an email about the team or the account: it opens the settings it is about. */
export const settingsButtonWords: Record<Language, string> = { en: 'Open settings', es: 'Abrir ajustes' }

/** The ready-made roles' names, as the app's Roles screen says them. */
export const readyRoleWords: Record<string, Record<Language, string>> = {
  admin: { en: 'Administrator', es: 'Administrador' },
  billing: { en: 'Billing', es: 'Facturación' },
  driver: { en: 'Delivery person', es: 'Repartidor' },
  customer: { en: 'Customer', es: 'Cliente' },
  customer_view: { en: 'Customer, view only', es: 'Cliente, solo ver' },
}

/** The account's keys, by kind. */
export const keyWords: Record<string, Record<Language, string>> = {
  votel_api_key: { en: 'Votel API key', es: 'clave API de Votel' },
  votel_webhook_secret: { en: 'Votel webhook secret', es: 'secreto del webhook de Votel' },
  votel_email_webhook: { en: 'Votel email webhook', es: 'webhook de correo de Votel' },
  google_places_key: { en: 'Google Places key', es: 'clave de Google Places' },
}

/** The words around every email. */
export const emailWords: Record<Language, { open: string; why: string }> = {
  en: { open: 'Open the order', why: 'Change what you are told about in the app’s settings.' },
  es: { open: 'Abrir el pedido', why: 'Cambie qué avisos recibe en los ajustes de la app.' },
}

/**
 * The words around an email to someone with no account (a billing contact, a location's address, a
 * signer by email): they have no settings to change, so they are told to ask the business (owner,
 * 2026-12-08).
 */
export function emailWordsFor(language: Language, withoutAccount?: { business: string }): { open: string; why: string } {
  if (!withoutAccount) return emailWords[language]
  const why =
    language === 'es'
      ? `Para dejar de recibir estos correos, responda o contacte a ${withoutAccount.business}.`
      : `To stop these emails, reply or contact ${withoutAccount.business}.`
  return { ...emailWords[language], why }
}

/** A delivery day as a reader says it: "Fri, Nov 28", "vie, 28 nov". */
export function sayDate(date: string, language: Language): string {
  const day = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(day.getTime())) return date
  return new Intl.DateTimeFormat(language === 'es' ? 'es-US' : 'en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(day)
}

/** A clock time as a reader says it: "9:00 AM", "9:00 a. m.". */
export function sayTime(time: string, language: Language): string {
  const at = new Date(`2000-01-01T${time.slice(0, 5)}:00Z`)
  if (Number.isNaN(at.getTime())) return time
  return new Intl.DateTimeFormat(language === 'es' ? 'es-US' : 'en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(at)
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
    replaces: facts.replaces ?? '',
    invoiceLine: facts.invoice ? ` ${invoiceWord[language]} ${facts.invoice}.` : '',
    lines: sayLines(facts.lines ?? [], language),
    noteLine: facts.note ? `\n${noteWord[language]}: ${facts.note}` : '',
    reasonLine: facts.reason ? ` ${reasonWord[language]}: ${facts.reason}` : '',
    changesLine: facts.changes && facts.changes.length > 0 ? `${changedWord[language]}:\n${sayChanges(facts.changes, language)}\n` : '',
    previousDate: facts.previousDate ? sayDate(facts.previousDate, language) : '',
    favorite: facts.favorite ?? '',
    time: facts.time ? sayTime(facts.time, language) : '',
    by: facts.by ?? '',
    signer: facts.signer ?? '',
    person: facts.person ?? '',
    role: facts.role?.[language] ?? '',
    key: facts.key?.[language] ?? '',
  }
  return { title: fill(own?.subject ?? app.subject, values).trim(), body: fill(own?.body ?? app.body, values).trim() }
}
