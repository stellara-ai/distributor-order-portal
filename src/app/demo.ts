const storageKey = 'order-portal.demo'

/**
 * Whether this visit shows the demo on invented data instead of the signed-in app. A link
 * with ?data= starts it and it lasts as long as the tab. Local and staging builds only.
 */
export function isDemo(mode: string, search: string, storage: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  if (mode === 'production') return false
  if (new URLSearchParams(search).has('data')) storage.setItem(storageKey, '1')
  return storage.getItem(storageKey) === '1'
}
