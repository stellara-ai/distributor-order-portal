import { onScopeDispose, ref } from 'vue'

/** How long a ticked row stays where it was before it moves. */
export const SETTLE_MS = 1000

/**
 * Rows ticked a moment ago, held where they were so nothing moves under a tap in progress. They
 * let go together a second after the last tap: another tap in that second makes them wait.
 */
export function useSettling() {
  const held = ref<ReadonlySet<string>>(new Set())
  let timer: ReturnType<typeof setTimeout> | undefined

  function hold(key: string) {
    held.value = new Set([...held.value, key])
    clearTimeout(timer)
    timer = setTimeout(() => (held.value = new Set()), SETTLE_MS)
  }

  onScopeDispose(() => clearTimeout(timer))
  return { held, hold }
}
