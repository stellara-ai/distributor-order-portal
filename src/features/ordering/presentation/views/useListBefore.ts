import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { usePreferencesStore } from '@/shared/preferences'

/** The list of products the chef came from; on a screen opened directly, the one the app opens on. */
export function useListBefore() {
  const router = useRouter()
  const preferences = usePreferencesStore()
  return computed<'order-usual' | 'order-catalog'>(() => {
    const previous: unknown = window.history.state?.back
    const name = typeof previous === 'string' ? router.resolve(previous).name : undefined
    if (name === 'order-usual' || name === 'order-catalog') return name
    return preferences.startView === 'all' ? 'order-catalog' : 'order-usual'
  })
}
