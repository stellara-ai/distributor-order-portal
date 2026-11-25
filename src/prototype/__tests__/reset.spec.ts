import { describe, expect, it } from 'vitest'

import { clearPrototypeData } from '../reset'

/** A storage whose keys can be listed, like the browser's. */
function storageWith(entries: Record<string, string>): globalThis.Storage {
  const storage = { ...entries }
  Object.defineProperty(storage, 'removeItem', { value: (key: string) => Reflect.deleteProperty(storage, key) })
  return storage as unknown as globalThis.Storage
}

describe('resetting the demo data', () => {
  it('forgets orders and drafts, and keeps the language, the panel and anything that is not ours', () => {
    const storage = storageWith({
      'order-portal.prototype-orders.v3': '{}',
      'order-portal.drafts.v1': '{}',
      'order-portal.preferences.v1': '{}',
      'order-portal.prototype.v1': '{}',
      'another-app': 'x',
    })
    clearPrototypeData(storage)
    expect(Object.keys(storage).sort()).toEqual(['another-app', 'order-portal.preferences.v1', 'order-portal.prototype.v1'])
  })
})
