import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'

import type { SettingKey } from '@core/settings'
import type { Surfaces } from '@core/surfaces'
import { previewSurfaces } from '@/shared/brand'

const keys = ['brand.glass', 'brand.card', 'brand.productCard', 'brand.favoriteCard', 'brand.fieldStyle', 'brand.buttonDepth', 'brand.topBarDepth', 'brand.topBarFlatAtRest', 'brand.actionsTint'] as const satisfies readonly SettingKey[]

/**
 * The brand screen's surfaces tried on before they are saved: a slider moving or a choice tapped shows
 * across the whole app at once (`tryOn`). What is tried is let go once its setting comes back saved;
 * a refused save, or leaving the screen with something only tried, puts the saved look back.
 */
export function useSurfaceTrial(get: (key: SettingKey) => unknown, errors: () => Partial<Record<SettingKey, string>>) {
  const saved = computed<Surfaces>(() => ({ glass: get('brand.glass'), card: get('brand.card'), productCard: get('brand.productCard'), favoriteCard: get('brand.favoriteCard'), fieldStyle: get('brand.fieldStyle'), buttonDepth: get('brand.buttonDepth'), topBarDepth: get('brand.topBarDepth'), topBarFlatAtRest: get('brand.topBarFlatAtRest'), actionsTint: get('brand.actionsTint') }))
  const trying = shallowRef<Surfaces>({})

  const show = () => previewSurfaces(saved.value, trying.value)
  function putBack() {
    if (Object.keys(trying.value).length === 0) return
    trying.value = {}
    show()
  }

  watch(() => JSON.stringify(saved.value), putBack)
  watch(
    () => keys.some((key) => errors()[key]),
    (refused) => refused && putBack(),
  )
  onBeforeUnmount(putBack)

  return {
    tryOn(part: Surfaces) {
      trying.value = { ...trying.value, ...part }
      show()
    },
  }
}
