/**
 * What may leave for the error tracker: text with no email address or phone number in it, and
 * never longer than the tracker needs. The browser and the server scrub the same way.
 */

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
// Seven or more digits, allowing the spaces, dots, dashes and brackets a phone number is written with.
const PHONE = /\+?\(?\d[\d\s().-]{5,}\d/g

export const ERROR_TEXT_LIMIT = 1000

export function scrubErrorText(text: string): string {
  const scrubbed = text.replace(EMAIL, '[email]').replace(PHONE, (match) => (match.replace(/\D/g, '').length >= 7 ? '[phone]' : match))
  return scrubbed.length > ERROR_TEXT_LIMIT ? `${scrubbed.slice(0, ERROR_TEXT_LIMIT - 1)}…` : scrubbed
}
