import { computed, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Arrival } from '@core/signing'

/** The name of each question before the signature, as every settings page says it. */
export function useArrivalWords(): (arrival: Arrival) => string {
  const { t } = useI18n()
  const words: Record<Arrival, () => string> = {
    presets: () => t('signingSettings.presets'),
    reasons: () => t('signingSettings.ownReasons'),
    none: () => t('signingSettings.none'),
  }
  return (arrival) => words[arrival]()
}

/** The three questions, in their order on every page. */
export function useArrivalOptions(): ComputedRef<{ value: Arrival; label: string }[]> {
  const said = useArrivalWords()
  return computed(() => (['presets', 'reasons', 'none'] as const).map((value) => ({ value, label: said(value) })))
}
