import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { channelSwitchesOf } from '../../core/settings.ts'
import { type EventChoiceContext, markRead, myEvents, type NotificationStore, setMyEvent, setMyLanguage, setMyOthersOrders } from '../notifications.ts'

const id = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const noChoices = { setLanguage: async () => 1, eventContext: async () => undefined, setEventChoice: async () => undefined, setOthersOrders: async () => undefined }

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

describe("one's own events", () => {
  const driver = (): EventChoiceContext => ({ side: 'team', group: 'drivers', chains: [[{ level: 'business', values: [] }]], choices: [], channels: channelSwitchesOf({ business: {} }) })
  function eventStore(context: EventChoiceContext | undefined) {
    return {
      ...noChoices,
      markRead: async () => 0,
      eventContext: vi.fn(async () => context),
      setEventChoice: vi.fn(async (choice: Parameters<NotificationStore['setEventChoice']>[0]) => {
        if (!context) return
        context.choices = context.choices.filter((row) => !(row.event === choice.event && row.channel === choice.channel))
        if (choice.value !== null) context.choices.push({ event: choice.event, channel: choice.channel, on: choice.value })
      }),
    }
  }

  it('turns Push on for an event the business allows, and back to following', async () => {
    const store = eventStore(driver())
    const { events } = await setMyEvent(store, { event: 'ordered', channel: 'push', on: true })
    expect(events.find((row) => row.event === 'ordered')?.channels.find((channel) => channel.channel === 'push')?.on).toBe(true)
    const again = await setMyEvent(store, { event: 'ordered', channel: 'push', on: null })
    expect(again.events.find((row) => row.event === 'ordered')?.channels.find((channel) => channel.channel === 'push')?.on).toBe(false)
  })

  it('refuses a channel the business has off for the event', async () => {
    const store = eventStore(driver())
    await expect(setMyEvent(store, { event: 'ordered', channel: 'email', on: true })).rejects.toBeInstanceOf(RefusedError)
    expect(store.setEventChoice).not.toHaveBeenCalled()
  })

  it('lets a person clear their own choice on a channel the business has off, so Reset always works', async () => {
    const store = eventStore(driver())
    await setMyEvent(store, { event: 'ordered', channel: 'email', on: null })
    expect(store.setEventChoice).toHaveBeenCalledWith({ event: 'ordered', channel: 'email', value: null })
  })

  it('refuses someone who is no longer a member', async () => {
    await expect(myEvents(eventStore(undefined))).rejects.toBeInstanceOf(RefusedError)
  })

  it('sends on no channel the business has off', async () => {
    const off = eventStore({ ...driver(), channels: channelSwitchesOf({ business: { 'channels.email': false } }) })
    expect((await myEvents(off)).sendable).not.toContain('email')
    expect((await myEvents(eventStore(driver()))).sendable).toContain('email')
  })

  it.each([undefined, {}, { event: 'ordered', channel: 'push' }, { event: 'nope', channel: 'push', on: true }, { event: 'ordered', channel: 'fax', on: true }])('refuses %j before asking', async (input) => {
    const store = eventStore(driver())
    await expect(setMyEvent(store, input)).rejects.toBeInstanceOf(RefusedError)
    expect(store.eventContext).not.toHaveBeenCalled()
  })
})

describe('orders others place', () => {
  const customer = (othersOrders?: { on: boolean }): EventChoiceContext => ({
    side: 'customers',
    chains: [[{ level: 'business', values: [] }]],
    choices: [],
    channels: channelSwitchesOf({ business: {} }),
    ...(othersOrders ? { othersOrders } : {}),
  })
  function store(context: EventChoiceContext | undefined) {
    return {
      ...noChoices,
      markRead: async () => 0,
      eventContext: vi.fn(async () => context),
      setOthersOrders: vi.fn(async (on: boolean) => {
        if (context?.othersOrders) context.othersOrders = { on }
      }),
    }
  }

  it('is offered only to a customer with a location that tells whoever ordered', async () => {
    expect((await myEvents(store(customer({ on: false })))).othersOrders).toEqual({ on: false })
    expect(await myEvents(store(customer()))).not.toHaveProperty('othersOrders')
  })

  it('turns on and off for the caller, safe to repeat', async () => {
    const mine = store(customer({ on: false }))
    expect((await setMyOthersOrders(mine, { on: true })).othersOrders).toEqual({ on: true })
    expect((await setMyOthersOrders(mine, { on: true })).othersOrders).toEqual({ on: true })
    expect((await setMyOthersOrders(mine, { on: false })).othersOrders).toEqual({ on: false })
    expect(mine.setOthersOrders).toHaveBeenCalledTimes(3)
  })

  it('refuses where it is not offered: everyone there is told, the team, or no longer a member', async () => {
    const driver: EventChoiceContext = { side: 'team', group: 'drivers', chains: [[{ level: 'business', values: [] }]], choices: [], channels: channelSwitchesOf({ business: {} }) }
    for (const context of [customer(), driver, undefined]) {
      const asked = store(context)
      await expect(setMyOthersOrders(asked, { on: true })).rejects.toBeInstanceOf(RefusedError)
      expect(asked.setOthersOrders).not.toHaveBeenCalled()
    }
  })

  it.each([undefined, {}, { on: null }, { on: 'yes' }])('refuses %j before asking', async (input) => {
    const asked = store(customer({ on: false }))
    await expect(setMyOthersOrders(asked, input)).rejects.toBeInstanceOf(RefusedError)
    expect(asked.eventContext).not.toHaveBeenCalled()
  })
})
