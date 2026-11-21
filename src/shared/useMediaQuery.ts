import { getCurrentScope, onScopeDispose, ref, type Ref } from 'vue'

/**
 * Whether a CSS media query matches, kept up to date as the window or the device
 * changes. Used where a screen is laid out differently, not just restyled, by width.
 */
export function useMediaQuery(query: string): Readonly<Ref<boolean>> {
  const media = globalThis.matchMedia?.(query)
  const matches = ref(media?.matches ?? false)
  const update = (event: MediaQueryListEvent) => (matches.value = event.matches)
  media?.addEventListener('change', update)
  if (getCurrentScope()) onScopeDispose(() => media?.removeEventListener('change', update))
  return matches
}

/** The office's desk layout starts at this width; narrower screens get the phone layout. */
export const deskQuery = '(min-width: 1024px)'
