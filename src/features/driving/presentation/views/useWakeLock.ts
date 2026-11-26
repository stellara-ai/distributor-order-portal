import { onBeforeUnmount, onMounted } from 'vue'

/**
 * Keeps the phone's screen on while a stop is open, so it is not dark when it is handed over.
 * Where the browser cannot, nothing changes. Taken again when the app comes back to the front.
 */
export function useWakeLock() {
  let lock: WakeLockSentinel | undefined

  async function take() {
    if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
    try {
      lock = await navigator.wakeLock.request('screen')
    } catch {
      // Refused (low battery, or not allowed here): the screen dims as usual.
      lock = undefined
    }
  }
  const onVisible = () => void take()

  onMounted(() => {
    void take()
    document.addEventListener('visibilitychange', onVisible)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisible)
    void lock?.release()
  })
}
