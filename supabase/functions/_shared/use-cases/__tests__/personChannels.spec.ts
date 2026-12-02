import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { setPersonChannels } from '../personChannels.ts'

const id = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'

describe('the channels the office offers a person', () => {
  it('keeps them once each, in a fixed order', async () => {
    const store = { setChannels: vi.fn(async () => undefined) }
    expect(await setPersonChannels(store, { id, channels: ['whatsapp', 'email', 'sms'] })).toEqual({ id, channels: ['email', 'sms', 'whatsapp'] })
    expect(store.setChannels).toHaveBeenCalledWith(id, ['email', 'sms', 'whatsapp'])
  })

  it('may take every channel away, leaving the in-app list', async () => {
    const store = { setChannels: vi.fn(async () => undefined) }
    expect(await setPersonChannels(store, { id, channels: [] })).toEqual({ id, channels: [] })
  })

  it.each([{ id, channels: ['in_app'] }, { id, channels: ['fax'] }, { id: 'nope', channels: [] }, {}])('refuses %j', async (input) => {
    const store = { setChannels: vi.fn(async () => undefined) }
    await expect(setPersonChannels(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.setChannels).not.toHaveBeenCalled()
  })
})
