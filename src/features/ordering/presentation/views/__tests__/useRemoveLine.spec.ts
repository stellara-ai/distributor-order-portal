// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, createApp, ref } from 'vue'
import { createI18n } from 'vue-i18n'

import { useDraftStore } from '../../../state/draft'
import { UNDO_MS, useRemoveLine } from '../useRemoveLine'

const milk = { id: 'milk', categoryId: 'dairy', name: { en: 'Milk', es: 'Leche' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 100 }

/** The order in hand, as much of it as taking a line out uses. */
function orderFor(drafts: ReturnType<typeof useDraftStore>) {
  const draftKey = ref('kitchen')
  return {
    draftKey,
    drafts,
    draft: computed(() => drafts.draftFor('kitchen')),
    lines: computed(() => Object.entries(drafts.draftFor('kitchen').quantities).map(([, quantity]) => ({ product: milk, quantity }))),
    requests: computed(() => drafts.draftFor('kitchen').requests),
    setQuantity: (id: string, quantity: number) => drafts.setQuantity('kitchen', id, quantity),
  }
}

function withSetup<T>(run: () => T): T {
  let result: T | undefined
  const app = createApp({ setup: () => ((result = run()), () => null) })
  app.use(createI18n({ legacy: false, locale: 'es', messages: { es: {} } }))
  app.mount(document.createElement('div'))
  return result as T
}

describe('taking one line out', () => {
  beforeEach(() => {
    // The drafts are kept in the browser's storage: each test starts with an empty one of its own.
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) })
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('takes a product out, and Undo puts back the same quantity', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 30000)
    const order = orderFor(drafts)
    const remover = withSetup(() => useRemoveLine(order as never))
    remover.remove('milk')
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
    expect(remover.removedName.value).toBe('Leche')
    remover.undo()
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 30000 })
    expect(remover.removedName.value).toBeUndefined()
  })

  it('takes a request out, and Undo puts it back where it was', () => {
    const drafts = useDraftStore()
    const basil = drafts.addRequest('kitchen', 'Basil')
    drafts.addRequest('kitchen', 'Thyme')
    const remover = withSetup(() => useRemoveLine(orderFor(drafts) as never))
    remover.remove(basil.id)
    expect(drafts.draftFor('kitchen').requests.map(({ text }) => text)).toEqual(['Thyme'])
    remover.undo()
    expect(drafts.draftFor('kitchen').requests.map(({ text }) => text)).toEqual(['Basil', 'Thyme'])
  })

  it('lets Undo go after a few seconds', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 2000)
    const remover = withSetup(() => useRemoveLine(orderFor(drafts) as never))
    remover.remove('milk')
    vi.advanceTimersByTime(UNDO_MS)
    expect(remover.removedName.value).toBeUndefined()
    remover.undo()
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
  })

  it('replaces the order with a favorite, and Undo brings back the products it had', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 3000)
    const remover = withSetup(() => useRemoveLine(orderFor(drafts) as never))
    remover.replace({ eggs: 2000 }, 'fav-1', 'Weekday order')
    expect(drafts.draftFor('kitchen').quantities).toEqual({ eggs: 2000 })
    expect(drafts.draftFor('kitchen').favorite).toBe('fav-1')
    expect(remover.removedName.value).toBe('Weekday order')
    remover.undo()
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 3000 })
    expect(drafts.draftFor('kitchen').favorite).toBeUndefined()
  })

  it('moving from favorite to favorite, Undo brings back the order from before the first', () => {
    const drafts = useDraftStore()
    drafts.setQuantity('kitchen', 'milk', 3000)
    const remover = withSetup(() => useRemoveLine(orderFor(drafts) as never))
    remover.replace({ eggs: 2000 }, 'fav-1', 'Weekday order')
    remover.replace({ flour: 1000 }, 'fav-2', 'Weekend order')
    expect(drafts.draftFor('kitchen').quantities).toEqual({ flour: 1000 })
    expect(remover.removedName.value).toBe('Weekend order')
    remover.undo()
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 3000 })
  })

  it('fills an empty order from a favorite with nothing to undo', () => {
    const drafts = useDraftStore()
    const remover = withSetup(() => useRemoveLine(orderFor(drafts) as never))
    remover.replace({ eggs: 2000 }, 'fav-1', 'Weekday order')
    expect(drafts.draftFor('kitchen').quantities).toEqual({ eggs: 2000 })
    expect(remover.notice.value).toBeUndefined()
  })
})
