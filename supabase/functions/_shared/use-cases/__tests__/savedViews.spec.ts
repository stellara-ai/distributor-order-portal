import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { removeView, saveView, setViewBar } from '../savedViews.ts'

const id = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const store = () => ({ save: vi.fn(async () => undefined), remove: vi.fn(async () => undefined), setBar: vi.fn(async () => undefined) })

describe('saving a view', () => {
  it('keeps the name trimmed and only the search the address understands', async () => {
    const kept = store()
    const view = await saveView(kept, { id, name: '  Hospital this month ', search: { range: 'thisMonth', status: 'confirmed,nope', view: 'all', order: '1040', junk: 'x' }, shared: true })
    expect(view).toEqual({ id, name: 'Hospital this month', search: { range: 'thisMonth', status: 'confirmed' }, shared: true })
    expect(kept.save).toHaveBeenCalledWith(view)
  })

  it.each([
    { id, name: '', search: {}, shared: false },
    { id, name: 'x'.repeat(41), search: {}, shared: false },
    { id: 'nope', name: 'A', search: {}, shared: false },
    { id, name: 'A', search: { q: 3 }, shared: false },
    {},
  ])('refuses %j', async (input) => {
    const kept = store()
    await expect(saveView(kept, input)).rejects.toBeInstanceOf(RefusedError)
    expect(kept.save).not.toHaveBeenCalled()
  })
})

describe('removing a view', () => {
  it('takes it away by id, and refuses anything else', async () => {
    const kept = store()
    expect(await removeView(kept, { id })).toEqual({ id })
    expect(kept.remove).toHaveBeenCalledWith(id)
    await expect(removeView(kept, { id: 'nope' })).rejects.toBeInstanceOf(RefusedError)
  })
})

describe('the views bar', () => {
  it('keeps built-in and saved views in the order given, and an empty bar', async () => {
    const kept = store()
    expect(await setViewBar(kept, { views: ['confirmed', id, 'ready'] })).toEqual({ views: ['confirmed', id, 'ready'] })
    expect(kept.setBar).toHaveBeenCalledWith(['confirmed', id, 'ready'])
    expect(await setViewBar(kept, { views: [] })).toEqual({ views: [] })
  })

  it.each([
    { views: ['all'] },
    { views: ['ready', 'ready'] },
    { views: ['ready', 'needsLook', 'confirmed', id, '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a11', '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a12'] },
    { views: ['nope'] },
    { views: 'ready' },
    {},
  ])('refuses %j', async (input) => {
    const kept = store()
    await expect(setViewBar(kept, input)).rejects.toBeInstanceOf(RefusedError)
    expect(kept.setBar).not.toHaveBeenCalled()
  })
})
