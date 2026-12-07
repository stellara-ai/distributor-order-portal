import { computed, type ComputedRef, watch } from 'vue'

import { applyBrand, type BarMark, barMark, type BusinessBrand } from './brand'
import { siteName } from './pageTitle'
import { usePreferencesStore } from './preferences'

/**
 * Puts the business's brand on the page once its session arrives (its colors replace the app's
 * own, its name the app's in the browser's tab), and gives its images for the top bar, following the person's appearance as it changes.
 */
export function useBusinessBrand(brand: () => BusinessBrand | undefined): ComputedRef<BarMark> {
  // While the session is on its way the page keeps what it shows (the brand remembered or read at
  // start), so the app's own look never shows between two of the business's.
  watch(brand, (shown) => shown && applyBrand(shown), { immediate: true })
  watch(() => brand()?.name, (name) => name && (siteName.value = name), { immediate: true })
  const preferences = usePreferencesStore()
  return computed(() => barMark(brand(), preferences.theme))
}
