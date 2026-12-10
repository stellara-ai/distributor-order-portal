/**
 * What a notice says as a text message: the business's name (carriers want the sender named), the
 * notice's title, the link that opens it in the app, and how to stop. One short text, not the email's
 * body: the app holds the detail.
 *
 * Pure, no I/O. The words come from the notice already made (core/notificationWords.ts).
 */
import type { Language } from './notifications.ts'

const stopWords: Record<Language, string> = { en: 'Reply STOP to opt out', es: 'Responda STOP para no recibir más' }

/** One line, and "·" as "-": the dot is outside the plain set phones send at 160 characters a text. */
const plain = (text: string): string => text.replace(/·/g, '-').replace(/\s+/g, ' ').trim()

export function smsText({ business, title, link, language }: { business: string; title: string; link?: string; language: Language }): string {
  return [`${plain(business)}: ${plain(title)}`, ...(link ? [link] : []), stopWords[language]].join('\n')
}

const codeWords: Record<Language, (code: string, business: string) => string> = {
  en: (code, business) => `Use verification code ${code} for ${business}`,
  es: (code, business) => `Use el código de verificación ${code} para ${business}`,
}

const tapWords: Record<Language, string> = { en: 'Or tap to sign in:', es: 'O toque para entrar:' }

/**
 * A sign-in code as a text, as short as the owner asked (2026-12-09): the code and the business's
 * name, as every text names it. No STOP line: the person asked for this one text. The link, when there
 * is one, signs in with a tap instead (`signInLink.ts`). The last line binds the code to the app's
 * address, so iPhones and Android's Chrome offer it on the keyboard there and nowhere else
 * (origin-bound one-time codes).
 */
export function smsCodeText({ business, code, host, link, language }: { business: string; code: string; host?: string; link?: string; language: Language }): string {
  return [codeWords[language](code, plain(business)), ...(link ? [`${tapWords[language]} ${link}`] : []), ...(host ? ['', `@${host} #${code}`] : [])].join('\n')
}
