import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { type EventSettingsStore, readEventSettings, saveEventSettings, saveTellEveryone } from '../eventSettings.ts'

const client = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const location = '8b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'

function fakeStore(found = true) {
  return {
    read: vi.fn(async () => (found ? { level: 'business' as const, chain: [{ level: 'business' as const, values: [] }], everyone: { own: false, inherited: false } } : undefined)),
    save: vi.fn(async () => undefined),
    saveEveryone: vi.fn(async () => undefined),
  } satisfies EventSettingsStore
}

describe('the events’ settings', () => {
  it('reads a level, and refuses one that is not the business’s', async () => {
    expect((await readEventSettings(fakeStore(), { clientId: client })).level).toBe('business')
    await expect(readEventSettings(fakeStore(false), { locationId: location })).rejects.toBeInstanceOf(RefusedError)
  })

  it('refuses a client and a location at once', async () => {
    await expect(readEventSettings(fakeStore(), { clientId: client, locationId: location })).rejects.toBeInstanceOf(RefusedError)
  })

  it('saves a level’s own answers, null to follow again', async () => {
    const store = fakeStore()
    const changes = [{ side: 'customers', event: 'delivered', setting: 'email', value: false }, { side: 'customers', event: 'invoiced', setting: 'page', value: null }]
    expect(await saveEventSettings(store, { place: { locationId: location }, changes })).toEqual({ saved: 2 })
    expect(store.save).toHaveBeenCalledWith({ locationId: location }, changes)
  })

  it.each([
    ['the team below the business', { place: { clientId: client }, changes: [{ side: 'team', event: 'ordered', setting: 'email', value: true }] }],
    ['Show who for the team', { place: {}, changes: [{ side: 'team', event: 'ordered', setting: 'who', value: true }] }],
    ['a team group for customers', { place: {}, changes: [{ side: 'customers', event: 'ordered', setting: 'drivers', value: true }] }],
    ['an event that does not exist', { place: {}, changes: [{ side: 'team', event: 'party', setting: 'email', value: true }] }],
    ['nothing', { place: {}, changes: [] }],
  ])('refuses %s', async (_, input) => {
    const store = fakeStore()
    await expect(saveEventSettings(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.save).not.toHaveBeenCalled()
  })

  it('saves who is told, and never leaves the business without an answer', async () => {
    const store = fakeStore()
    expect(await saveTellEveryone(store, { place: { clientId: client }, everyone: null })).toEqual({ everyone: null })
    await expect(saveTellEveryone(store, { place: {}, everyone: null })).rejects.toBeInstanceOf(RefusedError)
  })
})
