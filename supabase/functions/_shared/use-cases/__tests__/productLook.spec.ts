import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { type ProductLookStore, setProductLook } from '../productLook.ts'

const store = (changed = 1) => ({ setProductLook: vi.fn(async () => changed) }) satisfies ProductLookStore

describe('list or pictures', () => {
  it('keeps the person’s choice', async () => {
    const looks = store()
    await expect(setProductLook(looks, { look: 'pictures' })).resolves.toEqual({ look: 'pictures' })
    expect(looks.setProductLook).toHaveBeenCalledWith('pictures')
  })

  it.each([{ look: 'grid' }, {}])('refuses %j', async (input) => {
    const looks = store()
    await expect(setProductLook(looks, input)).rejects.toBeInstanceOf(RefusedError)
    expect(looks.setProductLook).not.toHaveBeenCalled()
  })

  it('refuses someone with no membership', async () => {
    await expect(setProductLook(store(0), { look: 'list' })).rejects.toBeInstanceOf(RefusedError)
  })
})
