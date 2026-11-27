import { computed, type ComputedRef, watch } from 'vue'

import { applyBrand, type BarMark, barMark, type BusinessBrand } from './brand'
import { usePreferencesStore } from './preferences'

/**
 * Puts the business's brand on the page once its session arrives (its colours replace Stellara's
 * defaults), and gives its images for the top bar, following the person's appearance as it changes.
 */
export function useBusinessBrand(brand: () => BusinessBrand | undefined): ComputedRef<BarMark> {
  watch(brand, applyBrand, { immediate: true })
  const preferences = usePreferencesStore()
  return computed(() => barMark(brand(), preferences.theme))
}
