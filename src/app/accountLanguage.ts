import { watch } from 'vue'

import { useSessionStore } from '@/features/session'
import type { AppLocale } from '@/shared/i18n'
import { usePreferencesStore } from '@/shared/preferences'

/**
 * The language a person picks for their screen is also the one their notifications and emails are
 * written in: a change made while signed in is kept on their account. Only a change is kept, so
 * a phone that never chose leaves the language the office set for them as it is.
 */
export function keepAccountLanguage(save: (language: AppLocale) => Promise<void>) {
  const session = useSessionStore()
  const preferences = usePreferencesStore()
  watch(
    () => preferences.locale,
    (language) => {
      if (!session.user) return
      save(language).catch((error: unknown) => console.error('Saving the language failed', error))
    },
  )
}
