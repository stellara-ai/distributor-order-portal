import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { channelSwitchesOf } from '../../core/settings.ts'
import { type ChoiceContext, markRead, type NotificationStore, setChoice, setMyLanguage } from '../notifications.ts'

const id = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const noChoices = { choiceContext: async () => undefined, setChoice: async () => undefined, setLanguage: async () => 1 }

const office: ChoiceContext = { membershipId: 'o', role: 'admin', places: [], allowances: [], defaults: [], preferences: [], channels: channelSwitchesOf({ business: {} }), offered: ['email', 'push'] }
function choiceStore(context: ChoiceContext | undefined) {
  const store = {
    markRead: async () => 0,
    setLanguage: async () => 1,
    choiceContext: vi.fn(async () => context),
    setChoice: vi.fn(async (choice: Parameters<NotificationStore['setChoice']>[0]) => {
      if (context) context.preferences = [...context.preferences.filter((row) => !(row.event === choice.event && row.channel === choice.channel)), { membershipId: context.membershipId, ...choice }]
    }),
  }
  return store
}

describe('marking notifications read', () => {
  it('marks the ones named, or all', async () => {
    const store = { ...noChoices, markRead: vi.fn(async (which: string[] | 'all') => (which === 'all' ? 3 : which.length)) }
    expect(await markRead(store, { ids: [id] })).toEqual({ marked: 1 })
    expect(store.markRead).toHaveBeenLastCalledWith([id])
    expect(await markRead(store, { all: true })).toEqual({ marked: 3 })
    expect(store.markRead).toHaveBeenLastCalledWith('all')
  })

  it.each([undefined, {}, { ids: [] }, { ids: ['not-an-id'] }, { all: false }, { ids: Array.from({ length: 201 }, () => id) }])('refuses %j', async (input) => {
    const store = { ...noChoices, markRead: vi.fn(async () => 0) }
    await expect(markRead(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.markRead).not.toHaveBeenCalled()
  })
})

describe('choosing one’s own notifications', () => {
  it('keeps a choice the person is shown, and answers with how they all stand', async () => {
    const store = choiceStore(structuredClone(office))
    const { choices } = await setChoice(store, { event: 'order_new', channel: 'email', enabled: true })
    expect(store.setChoice).toHaveBeenCalledWith({ event: 'order_new', channel: 'email', enabled: true })
    expect(choices.find((choice) => choice.event === 'order_new' && choice.channel === 'email')?.on).toBe(true)
  })

  it('changes nothing when asked for what is already so', async () => {
    const store = choiceStore(structuredClone(office))
    await setChoice(store, { event: 'order_new', channel: 'email', enabled: false })
    expect(store.setChoice).not.toHaveBeenCalled()
  })

  it.each([
    ['a locked switch', office, { event: 'order_new', channel: 'in_app', enabled: false }],
    ['an event not for the role', office, { event: 'order_confirmed', channel: 'email', enabled: false }],
    ['a channel not offered', office, { event: 'order_new', channel: 'sms', enabled: true }],
    ['a driver', { ...office, role: 'driver' as const }, { event: 'order_new', channel: 'email', enabled: true }],
    ['someone no longer a member', undefined, { event: 'order_new', channel: 'email', enabled: true }],
  ])('refuses %s', async (_, context, input) => {
    const store = choiceStore(context && structuredClone(context))
    await expect(setChoice(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.setChoice).not.toHaveBeenCalled()
  })

  it.each([undefined, {}, { event: 'order_new', channel: 'email' }, { event: 'nope', channel: 'email', enabled: true }])('refuses %j before asking', async (input) => {
    const store = choiceStore(structuredClone(office))
    await expect(setChoice(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.choiceContext).not.toHaveBeenCalled()
  })
})

describe('choosing one’s own language', () => {
  it('keeps it for the caller, safe to repeat', async () => {
    const store = { ...noChoices, markRead: async () => 0, setLanguage: vi.fn(async () => 1) }
    expect(await setMyLanguage(store, { language: 'es' })).toEqual({ language: 'es' })
    expect(await setMyLanguage(store, { language: 'es' })).toEqual({ language: 'es' })
    expect(store.setLanguage).toHaveBeenCalledWith('es')
  })

  it.each([undefined, {}, { language: 'fr' }, { language: 'ES' }])('refuses %j', async (input) => {
    const store = { ...noChoices, markRead: async () => 0, setLanguage: vi.fn(async () => 1) }
    await expect(setMyLanguage(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.setLanguage).not.toHaveBeenCalled()
  })

  it('refuses someone who is no longer a member', async () => {
    const store = { ...noChoices, markRead: async () => 0, setLanguage: async () => 0 }
    await expect(setMyLanguage(store, { language: 'en' })).rejects.toBeInstanceOf(RefusedError)
  })
})

describe('the business’s channel switches in one’s choices', () => {
  it('offers no switch for a channel the business has off, nor one the office has not offered the person', async () => {
    const off = choiceStore({ ...structuredClone(office), channels: channelSwitchesOf({ business: { 'channels.email': false } }) })
    await expect(setChoice(off, { event: 'cancel_requested', channel: 'email', enabled: true })).rejects.toBeInstanceOf(RefusedError)
    const notOffered = choiceStore({ ...structuredClone(office), offered: ['push'] })
    await expect(setChoice(notOffered, { event: 'cancel_requested', channel: 'email', enabled: true })).rejects.toBeInstanceOf(RefusedError)
    const open = choiceStore(structuredClone(office))
    const { choices } = await setChoice(open, { event: 'cancel_requested', channel: 'email', enabled: true })
    expect(choices.some((choice) => choice.event === 'cancel_requested' && choice.channel === 'email' && choice.on)).toBe(true)
  })
})

describe('the in-app list', () => {
  it('cannot be silenced', async () => {
    await expect(setChoice(choiceStore(structuredClone(office)), { event: 'order_new', channel: 'in_app', enabled: false })).rejects.toBeInstanceOf(RefusedError)
  })
})
