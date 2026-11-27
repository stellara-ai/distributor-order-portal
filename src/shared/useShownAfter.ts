import { onScopeDispose, ref, type Ref, watch, type WatchSource } from 'vue'

/**
 * Whether a loader shows: only once the wait has lasted `delay` (nothing flashes for a quick
 * answer), and once shown, for at least `atLeast` (nothing flickers when the answer follows at
 * once). 250 and 400 ms unless said.
 */
export function useShownAfter(busy: WatchSource<boolean>, { delay = 250, atLeast = 400 } = {}): Ref<boolean> {
  const shown = ref(false)
  let since = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  watch(
    busy,
    (isBusy) => {
      clearTimeout(timer)
      if (isBusy) {
        if (shown.value) return
        timer = setTimeout(() => {
          shown.value = true
          since = Date.now()
        }, delay)
      } else if (shown.value) {
        timer = setTimeout(() => (shown.value = false), Math.max(0, since + atLeast - Date.now()))
      }
    },
    { immediate: true },
  )
  onScopeDispose(() => clearTimeout(timer))
  return shown
}
