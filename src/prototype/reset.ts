/** What the device itself chose, which a reset keeps: language and appearance, and the prototype's own panel. */
const kept = new Set(['order-portal.preferences.v1', 'order-portal.prototype.v1'])

/** Forgets every order, change and draft made in the prototype on this device. */
export function clearPrototypeData(storage: globalThis.Storage): void {
  for (const key of Object.keys(storage)) {
    if (key.startsWith('order-portal.') && !kept.has(key)) storage.removeItem(key)
  }
}
