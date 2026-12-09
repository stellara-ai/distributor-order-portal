import { getCurrentScope, onScopeDispose, type Ref, ref } from 'vue'

/** Whether the screen matches a media query, kept current as the window changes. */
export function useMediaQuery(query: string): Readonly<Ref<boolean>> {
  const list = globalThis.matchMedia?.(query)
  const matches = ref(list?.matches ?? false)
  const update = (event: MediaQueryListEvent) => (matches.value = event.matches)
  list?.addEventListener('change', update)
  if (getCurrentScope()) onScopeDispose(() => list?.removeEventListener('change', update))
  return matches
}
