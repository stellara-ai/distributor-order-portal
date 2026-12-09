import { computed } from 'vue'

import { useMediaQuery } from '@/shared/mediaQuery'
import { usePreferencesStore } from '@/shared/preferences'
import type { useOrder } from './useOrder'

/**
 * Whether products show as pictures. Offered from a tablet up (48rem), where the business allows the
 * Pictures view and shows product photos; a phone keeps rows. The choice is kept on this device.
 */
export function usePictureView(order: ReturnType<typeof useOrder>) {
  const preferences = usePreferencesStore()
  const roomy = useMediaQuery('(min-width: 48rem)')
  const offered = computed(() => roomy.value && order.features.value.pictureView && order.showPhotos.value)
  const pictures = computed(() => offered.value && preferences.productLook === 'pictures')
  const look = computed({
    get: () => preferences.productLook,
    set: (value) => (preferences.productLook = value),
  })
  return { offered, pictures, look }
}
