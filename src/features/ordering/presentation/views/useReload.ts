import { watch } from 'vue'

import { useConnection } from '@/shared/connection'
import { useReloadFailed } from '../../data/queries'

/** Loads what failed to load: when the person asks, and by itself when the connection comes back. */
export function useReload(): () => void {
  const online = useConnection()
  const reloadFailed = useReloadFailed()
  const reload = () => void reloadFailed()
  watch(online, (isOnline) => {
    if (isOnline) reload()
  })
  return reload
}
