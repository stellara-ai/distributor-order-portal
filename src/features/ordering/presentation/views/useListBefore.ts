import { computed } from 'vue'
import { useRouter } from 'vue-router'

/** The tab the person came from: Products or Favorites; on a screen opened directly, Products. */
export function useListBefore() {
  const router = useRouter()
  return computed<'order-usual' | 'order-favorites'>(() => {
    const previous: unknown = window.history.state?.back
    const name = typeof previous === 'string' ? router.resolve(previous).name : undefined
    return name === 'order-favorites' ? 'order-favorites' : 'order-usual'
  })
}
