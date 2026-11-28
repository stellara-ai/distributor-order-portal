import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { markRead } from '../notifications.ts'

const id = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'

describe('marking notifications read', () => {
  it('marks the ones named, or all', async () => {
    const store = { markRead: vi.fn(async (which: string[] | 'all') => (which === 'all' ? 3 : which.length)) }
    expect(await markRead(store, { ids: [id] })).toEqual({ marked: 1 })
    expect(store.markRead).toHaveBeenLastCalledWith([id])
    expect(await markRead(store, { all: true })).toEqual({ marked: 3 })
    expect(store.markRead).toHaveBeenLastCalledWith('all')
  })

  it.each([undefined, {}, { ids: [] }, { ids: ['not-an-id'] }, { all: false }, { ids: Array.from({ length: 201 }, () => id) }])('refuses %j', async (input) => {
    const store = { markRead: vi.fn(async () => 0) }
    await expect(markRead(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.markRead).not.toHaveBeenCalled()
  })
})
