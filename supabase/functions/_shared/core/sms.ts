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
