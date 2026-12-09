import { computed, watch } from 'vue'

import { useMediaQuery } from '@/shared/mediaQuery'
import { usePreferencesStore } from '@/shared/preferences'
import { useSaveProductLook } from '../../data/queries'
import type { useOrder } from './useOrder'

/**
 * Whether products show as pictures. Offered from a tablet up (48rem), where the business allows the
 * Pictures view and shows product photos; a phone keeps rows. The choice is the person's, kept on the
 * server so it follows them to another device; this device shows its last answer at once meanwhile.
 */
export function usePictureView(order: ReturnType<typeof useOrder>) {
  const preferences = usePreferencesStore()
  const save = useSaveProductLook()
  const roomy = useMediaQuery('(min-width: 48rem)')

  // What the server keeps wins when the session is read, so a choice made on another device shows here.
  watch(
    () => order.session.data.value?.productLook,
    (kept) => {
      if (kept) preferences.productLook = kept
    },
    { immediate: true },
  )

  const offered = computed(() => roomy.value && order.features.value.pictureView && order.showPhotos.value)
  const pictures = computed(() => offered.value && preferences.productLook === 'pictures')
  const look = computed({
    get: () => preferences.productLook,
    set: (value) => {
      preferences.productLook = value
      save.mutate(value)
    },
  })
  return { offered, pictures, look }
}
