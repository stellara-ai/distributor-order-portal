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

const codeWords: Record<Language, (code: string) => string> = {
  en: (code) => `Your sign-in code is ${code}. It expires in 1 hour. Don't share it with anyone.`,
  es: (code) => `Su código para entrar es ${code}. Vence en 1 hora. No lo comparta con nadie.`,
}

/**
 * A sign-in code as a text: the business's name, the code, when it ends (an hour, as the email
 * says) and not to share it. No STOP line: the person asked for this one text. The last line binds
 * the code to the app's address, so iPhones and Android's Chrome offer it on the keyboard there and
 * nowhere else (origin-bound one-time codes).
 */
export function smsCodeText({ business, code, host, language }: { business: string; code: string; host?: string; language: Language }): string {
  return [`${plain(business)}: ${codeWords[language](code)}`, ...(host ? ['', `@${host} #${code}`] : [])].join('\n')
}
