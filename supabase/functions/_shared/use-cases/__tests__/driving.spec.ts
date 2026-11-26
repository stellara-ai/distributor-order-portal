import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { setLoaded } from '../driving.ts'

const a = '7f1c1f0e-1d2a-4c55-9a3e-2f0a6b8d9c01'
const b = '7f1c1f0e-1d2a-4c55-9a3e-2f0a6b8d9c02'

describe('putting lines on the truck', () => {
  it('passes each line once, and says how many changed', async () => {
    const store = { setLoaded: vi.fn(async (items: string[]) => items.length) }
    await expect(setLoaded(store, { items: [a, b, a], loaded: true })).resolves.toEqual({ changed: 2 })
    expect(store.setLoaded).toHaveBeenCalledWith([a, b], true)
  })

  it('refuses anything but a list of line ids and a yes or no', async () => {
    const store = { setLoaded: vi.fn(async () => 0) }
    for (const input of [undefined, { items: [], loaded: true }, { items: ['tomatoes'], loaded: true }, { items: [a], loaded: 'yes' }]) {
      await expect(setLoaded(store, input)).rejects.toBeInstanceOf(RefusedError)
    }
    expect(store.setLoaded).not.toHaveBeenCalled()
  })

  it('passes on the database\'s refusal for someone who is not the business\'s', async () => {
    const store = { setLoaded: vi.fn(async () => Promise.reject(new RefusedError('not_allowed'))) }
    await expect(setLoaded(store, { items: [a], loaded: false })).rejects.toMatchObject({ refusal: 'not_allowed' })
  })
})
