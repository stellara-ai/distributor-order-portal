import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { otherRulesOf } from '@core/actionReasons'
import { useOfficeSessionQuery } from '../../data/queries'
import type { ActionReasons } from '../components/reasonPick'
import { useUsualActionReasons } from '../components/usualActionReasons'

/** The business's reasons to cancel and to void or revise, as its sheets offer them; a list it has not set is the app's usual one. */
export function useActionReasons() {
  const session = useOfficeSessionQuery()
  const usual = useUsualActionReasons(useI18n().t)
  return computed<ActionReasons>(() => {
    const kept = session.data.value?.actionReasons ?? {}
    return { cancel: kept.cancel ?? usual.cancel(), correction: kept.correction ?? usual.correction(), ...otherRulesOf(kept) }
  })
}
