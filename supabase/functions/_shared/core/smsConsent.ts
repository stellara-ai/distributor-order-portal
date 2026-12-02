/**
 * Consent to receive text messages from a business: the two kinds people agree to apart, the exact
 * words beside each box (kept with every answer as proof of what was agreed to), and the phone
 * number as texts are sent. Pure, no I/O; the opt-in page, the notification settings and the server
 * all read the words from here, so what is shown is what is kept.
 */

export const smsConsentKinds = ['orders', 'marketing'] as const
export type SmsConsentKind = (typeof smsConsentKinds)[number]
export type ConsentLanguage = 'en' | 'es'

/** The words beside each box, with the business's name in them. Never ticked in advance. */
export function consentWording(kind: SmsConsentKind, language: ConsentLanguage, business: string): string {
  if (kind === 'orders') {
    return language === 'es'
      ? `Acepto recibir mensajes de texto de ${business} sobre mis pedidos: códigos para entrar, confirmaciones y cambios de pedidos, recordatorios, avisos de entrega y respuestas. La frecuencia varía. Pueden aplicarse cargos por mensajes y datos. Aceptar no es condición de compra. Responda HELP para ayuda y STOP para no recibir más.`
      : `I agree to receive text messages from ${business} about my orders: sign-in codes, order confirmations and changes, reminders, delivery updates and replies. Message frequency varies. Msg & data rates may apply. Consent is not a condition of purchase. Reply HELP for help, STOP to opt out.`
  }
  return language === 'es'
    ? `Acepto recibir mensajes de texto de ${business} con novedades y ofertas, como productos nuevos o de temporada. La frecuencia varía. Pueden aplicarse cargos por mensajes y datos. Aceptar no es condición de compra. Responda STOP para no recibir más.`
    : `I agree to receive text messages from ${business} with news and offers, such as new and seasonal products. Message frequency varies. Msg & data rates may apply. Consent is not a condition of purchase. Reply STOP to opt out.`
}

/**
 * A US mobile number as texts are sent (+1 and ten digits), from what a person types: with or
 * without +1, spaces, dashes, dots or brackets. Undefined when it is not a US number.
 */
export function usPhone(typed: string): string | undefined {
  const digits = typed.replace(/[\s().-]/g, '')
  const match = /^(?:\+?1)?([2-9]\d{2}[2-9]\d{6})$/.exec(digits)
  return match ? `+1${match[1]}` : undefined
}
