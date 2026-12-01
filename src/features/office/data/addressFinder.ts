import { useI18n } from 'vue-i18n'

import type { AddressFinder } from '../model/addressFinder'
import { useOfficeSource } from './source'

/** One finder per address field, in the screen's language. */
export function useAddressFinder(): AddressFinder {
  const source = useOfficeSource()
  const { locale } = useI18n()
  // Google's session token: a fresh version 4 UUID for every search, never reused.
  let session = crypto.randomUUID()
  const language = () => (locale.value === 'es' ? 'es' : 'en')
  return {
    check: (lines) => source.checkAddress(lines),
    suggest: (text) => source.suggestAddresses(text, session, language()),
    async pick(placeId) {
      const answer = await source.pickAddress(placeId, session, language())
      session = crypto.randomUUID()
      return answer
    },
    restart() {
      session = crypto.randomUUID()
    },
  }
}
