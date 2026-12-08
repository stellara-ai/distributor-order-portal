import { describe, expect, it } from 'vitest'

import type { EventValue } from '../events.ts'
import { alsoOtherGroup, type Audience, chefMayHear, choicesFor, dedupeKey, inDriverWindow, orderEventOf, truckKey, nextTryAfterMs, pastCutoff, type Person, readyEvents, recipientsOf } from '../notifications.ts'

const office = (id: string, language: 'en' | 'es' = 'en'): Person => ({ membershipId: id, role: 'admin', language, email: `${id}@example.com`, phone: null, channels: ['email', 'push', 'sms', 'whatsapp'] })
const chef: Person = { membershipId: 'chef', role: 'client', language: 'es', email: 'chef@example.com', phone: '+13055550100', channels: ['email', 'push', 'sms', 'whatsapp'] }
const driver = (id: string): Person => ({ ...office(id), role: 'driver' })

/** The business's own answers, then a location's. */
const set = (business: readonly EventValue[], location: readonly EventValue[] = []): Audience['chain'] => [
  { level: 'business', values: business },
  { level: 'client', values: [] },
  { level: 'location', values: location },
]

const audience = (overrides: Partial<Audience>): Audience => ({
  event: 'order_new',
  actorMembershipId: null,
  people: [],
  addresses: [],
  locationId: 'loc',
  chain: set([]),
  choices: [],
  available: ['in_app', 'email'],
  ...overrides,
})

describe('the event a notification tells of', () => {
  it('is its step’s, else its own', () => {
    expect(orderEventOf('driver_order_changed', 'edit_line')).toBe('products_changed')
    expect(orderEventOf('driver_order_changed', 'change_order')).toBe('changed')
    expect(orderEventOf('invoice_issued', 'reissue_invoice')).toBe('invoice_corrected')
    expect(orderEventOf('order_not_invoiced')).toBe('not_invoiced')
  })

  it('reaches the other team group only where that group has no words of its own', () => {
    expect(alsoOtherGroup('order_new', 'submit_order')).toBe(false)
    expect(alsoOtherGroup('driver_order_changed', 'edit_line')).toBe(true)
    expect(alsoOtherGroup('cancel_requested', 'ask_to_cancel')).toBe(true)
  })
})

describe('who hears a team event', () => {
  it('tells every office person in the list, in the app as the event starts', () => {
    const told = recipientsOf(audience({ event: 'order_new', action: 'submit_order', people: [office('a'), office('b', 'es')] }))
    expect(told).toEqual([
      { membershipId: 'a', channel: 'in_app', language: 'en' },
      { membershipId: 'b', channel: 'in_app', language: 'es' },
    ])
  })

  it('never tells the person who did it', () => {
    expect(recipientsOf(audience({ event: 'order_changed_by_chef', action: 'change_order', actorMembershipId: 'a', people: [office('a'), office('b')] }))).toEqual([{ membershipId: 'b', channel: 'in_app', language: 'en' }])
  })

  it('lets a person turn the app off, and Email on where the business has it on', () => {
    const email: EventValue = { side: 'team', event: 'ordered', setting: 'email', value: true }
    const told = recipientsOf(audience({ people: [office('a'), office('b')], chain: set([email]), choices: [{ membershipId: 'a', event: 'ordered', channel: 'in_app', on: false }, { membershipId: 'b', event: 'ordered', channel: 'email', on: false }] }))
    expect(told).toEqual([
      { membershipId: 'a', address: 'a@example.com', channel: 'email', language: 'en' },
      { membershipId: 'b', channel: 'in_app', language: 'en' },
    ])
  })

  it('sends Push only to whoever turned it on', () => {
    const told = recipientsOf(audience({ event: 'cancel_requested', people: [office('a'), office('b')], available: ['in_app', 'push'], choices: [{ membershipId: 'a', event: 'cancel_asked', channel: 'push', on: true }] }))
    expect(told.filter((recipient) => recipient.channel === 'push')).toEqual([{ membershipId: 'a', channel: 'push', language: 'en' }])
  })

  it('tells nobody on a channel the business turned off, whatever a person chose', () => {
    const off: EventValue = { side: 'team', event: 'ordered', setting: 'in_app', value: false }
    expect(recipientsOf(audience({ people: [office('a')], chain: set([off]), choices: [{ membershipId: 'a', event: 'ordered', channel: 'in_app', on: true }] }))).toEqual([])
  })

  it('reaches a group the event does not go to only once its people ask', () => {
    const changed = audience({ event: 'driver_order_changed', action: 'edit_line', people: [driver('d'), office('o')] })
    expect(recipientsOf(changed)).toEqual([{ membershipId: 'd', channel: 'in_app', language: 'en' }])
    expect(recipientsOf({ ...changed, choices: [{ membershipId: 'o', event: 'products_changed', channel: 'in_app', on: true }] })).toHaveLength(2)
  })

  it('reaches the office where the business sends it there', () => {
    const toOffice: EventValue = { side: 'team', event: 'products_changed', setting: 'office', value: true }
    expect(recipientsOf(audience({ event: 'driver_order_changed', action: 'edit_line', people: [office('o')], chain: set([toOffice]) }))).toEqual([{ membershipId: 'o', channel: 'in_app', language: 'en' }])
  })

  it('tells no customer of a team event', () => {
    expect(recipientsOf(audience({ people: [chef] }))).toEqual([])
  })
})

describe('who hears a customer event', () => {
  const confirmed = (overrides: Partial<Audience> = {}) => audience({ event: 'order_confirmed', action: 'issue_invoice', people: [chef], ...overrides })

  it('tells the chef who placed it, in their language, in the list and by email', () => {
    expect(recipientsOf(confirmed())).toEqual([
      { membershipId: 'chef', channel: 'in_app', language: 'es' },
      { membershipId: 'chef', address: 'chef@example.com', channel: 'email', language: 'es' },
    ])
  })

  it('tells everyone it is given, each marked when they have several locations', () => {
    const cook: Person = { membershipId: 'cook', role: 'client', language: 'en', email: 'cook@example.com', phone: null, channels: [], manyPlaces: true }
    expect(recipientsOf(confirmed({ people: [chef, cook] })).filter((recipient) => recipient.channel === 'in_app')).toEqual([
      { membershipId: 'chef', channel: 'in_app', language: 'es' },
      { membershipId: 'cook', channel: 'in_app', language: 'en', manyPlaces: true },
    ])
  })

  it('lets the chef turn a channel off', () => {
    const told = recipientsOf(confirmed({ choices: [{ membershipId: 'chef', event: 'invoiced', channel: 'email', on: false }] }))
    expect(told.map((recipient) => recipient.channel)).toEqual(['in_app'])
  })

  it('follows the location over the business', () => {
    const off: EventValue = { side: 'customers', event: 'invoiced', setting: 'email', value: false }
    expect(recipientsOf(confirmed({ chain: set([off]) })).map((recipient) => recipient.channel)).toEqual(['in_app'])
    expect(recipientsOf(confirmed({ chain: set([off], [{ ...off, value: true }]) })).map((recipient) => recipient.channel)).toEqual(['in_app', 'email'])
  })

  it('keeps chefMayHear for the old Preferences until they go', () => {
    expect(chefMayHear('order_changed_by_office', 'loc', [], false)).toBe(false)
  })

  it('also tells the location’s addresses on the channels on, each in its language, once', () => {
    const told = recipientsOf(confirmed({
      addresses: [
        { channel: 'email', address: 'Kitchen@Example.com', language: 'en' },
        { channel: 'email', address: 'chef@example.com', language: 'en' },
        { channel: 'sms', address: '+13055550101', language: 'en' },
      ],
    }))
    expect(told).toEqual([
      { membershipId: 'chef', channel: 'in_app', language: 'es' },
      { membershipId: 'chef', address: 'chef@example.com', channel: 'email', language: 'es' },
      { address: 'Kitchen@Example.com', channel: 'email', language: 'en' },
    ])
  })

  it('skips a channel with nowhere to send it', () => {
    const sms: EventValue = { side: 'customers', event: 'invoiced', setting: 'sms', value: true }
    const told = recipientsOf(confirmed({ people: [{ ...chef, phone: null }], available: ['sms'], chain: set([sms]), choices: [{ membershipId: 'chef', event: 'invoiced', channel: 'sms', on: true }] }))
    expect(told).toEqual([])
  })
})

describe('sending once', () => {
  it('keys a notification by its source, who and the channel', () => {
    expect(dedupeKey('e:7', { membershipId: 'm', channel: 'email', language: 'en', address: 'x@example.com' })).toBe('e:7:m:email')
    expect(dedupeKey('e:7', { address: 'Kitchen@Example.com', channel: 'email', language: 'en' })).toBe('e:7:kitchen@example.com:email')
  })

  it('waits longer after each failed try', () => {
    expect(nextTryAfterMs(1)).toBe(60_000)
    expect(nextTryAfterMs(2)).toBeGreaterThan(nextTryAfterMs(1))
    expect(nextTryAfterMs(9)).toBe(360 * 60_000)
  })
})

describe('the office’s changes, told as one', () => {
  const at = (minutes: number) => new Date(Date.UTC(2026, 10, 28, 10, minutes)).toISOString()
  const now = new Date(Date.UTC(2026, 10, 28, 10, 12))

  it('waits five minutes after the last change, then tells the last one only', () => {
    const events = [
      { id: 1, event: 'order_changed_by_office' as const, orderId: 'o', createdAt: at(0) },
      { id: 2, event: 'order_changed_by_office' as const, orderId: 'o', createdAt: at(4) },
      { id: 3, event: 'order_new' as const, orderId: 'p', createdAt: at(11) },
      { id: 4, event: 'order_changed_by_office' as const, orderId: 'q', createdAt: at(10) },
    ]
    const { ready, replaced, waiting } = readyEvents(events, now)
    expect(ready.map((event) => event.id)).toEqual([2, 3])
    expect(replaced.map((event) => event.id)).toEqual([1])
    expect(waiting.map((event) => event.id)).toEqual([4])
  })
})

describe('an order past its cutoff', () => {
  const zone = 'America/New_York'
  it('is late once the cutoff on the day before delivery has passed, in the business’s time', () => {
    // 15:00 in New York on Nov 27 is 20:00 UTC.
    expect(pastCutoff('2026-11-28', '15:00', zone, new Date('2026-11-27T19:59:00Z'))).toBe(false)
    expect(pastCutoff('2026-11-28', '15:00:00', zone, new Date('2026-11-27T20:00:00Z'))).toBe(true)
    expect(pastCutoff('2026-11-28', '15:00', zone, new Date('2026-11-28T06:00:00Z'))).toBe(true)
    expect(pastCutoff('2026-11-30', '15:00', zone, new Date('2026-11-28T23:00:00Z'))).toBe(false)
  })
})

describe('a person’s own choices', () => {
  const on = (choices: ReturnType<typeof choicesFor>, event: string, channel: string) => choices.find((choice) => choice.event === event && choice.channel === channel)

  it('give the office every office event, in-app locked on and email theirs to choose', () => {
    const choices = choicesFor({ membershipId: 'o', role: 'admin' }, [], [], [], [])
    expect(new Set(choices.map((choice) => choice.event)).size).toBe(6)
    expect(on(choices, 'order_new', 'in_app')).toMatchObject({ on: true, locked: true })
    expect(on(choices, 'order_new', 'email')).toMatchObject({ on: false, locked: false })
    expect(on(choices, 'cancel_requested', 'email')).toMatchObject({ on: false })
  })

  it('give a chef the chef events, on by the app’s defaults', () => {
    const choices = choicesFor({ membershipId: 'c', role: 'client' }, [{ id: 'loc', seesChanges: true }], [], [], [])
    expect(new Set(choices.map((choice) => choice.event))).toEqual(new Set(['order_confirmed', 'order_changed_by_office', 'delivery_moved', 'order_delivered', 'cancel_answered', 'invoice_corrected', 'order_canceled_by_office', 'order_reminder', 'favorite_ready', 'signed_for_you']))
    expect(on(choices, 'order_confirmed', 'email')).toMatchObject({ on: true, locked: false })
    expect(on(choices, 'order_confirmed', 'in_app')).toMatchObject({ on: true, locked: true })
  })

  it('leave out what a chef’s business does not allow at any of their locations, and changes where they are hidden', () => {
    const allowances = [{ locationId: null, event: 'order_delivered' as const, allowed: false }, { locationId: 'b', event: 'delivery_moved' as const, allowed: false }]
    const choices = choicesFor({ membershipId: 'c', role: 'client' }, [{ id: 'a', seesChanges: false }, { id: 'b', seesChanges: false }], allowances, [], [])
    const events = new Set(choices.map((choice) => choice.event))
    expect(events.has('order_delivered')).toBe(false)
    expect(events.has('order_changed_by_office')).toBe(false)
    expect(events.has('delivery_moved')).toBe(true)
  })

  it('show a person’s own choice over the business’s default, and the business’s over the app’s', () => {
    const defaults = [{ event: 'order_new' as const, role: 'admin' as const, channel: 'email' as const, enabled: true }]
    expect(on(choicesFor({ membershipId: 'o', role: 'admin' }, [], [], defaults, []), 'order_new', 'email')?.on).toBe(true)
    const mine = [{ membershipId: 'o', event: 'order_new' as const, channel: 'email' as const, enabled: false }]
    expect(on(choicesFor({ membershipId: 'o', role: 'admin' }, [], [], defaults, mine), 'order_new', 'email')?.on).toBe(false)
  })

  it('give a driver the driver events, in the app always', () => {
    const choices = choicesFor({ membershipId: 'd', role: 'driver' }, [], [], [], [])
    expect(new Set(choices.map((choice) => choice.event))).toEqual(new Set(['driver_order_new', 'driver_order_changed', 'driver_order_canceled', 'driver_delivery_moved']))
    expect(on(choices, 'driver_order_new', 'in_app')).toMatchObject({ on: true, locked: true })
    expect(on(choices, 'driver_order_new', 'email')).toMatchObject({ on: false, locked: false })
  })
})

describe('what drivers hear of', () => {
  const zone = 'America/New_York'
  // Ten at night of the 28th in New York: today is the 28th, tomorrow the 29th.
  const night = new Date('2026-11-29T03:00:00Z')

  it('orders for today or tomorrow where the business is, or moved from one of them', () => {
    expect(inDriverWindow(['2026-11-28'], zone, night)).toBe(true)
    expect(inDriverWindow(['2026-11-29'], zone, night)).toBe(true)
    expect(inDriverWindow(['2026-11-30'], zone, night)).toBe(false)
    expect(inDriverWindow(['2026-12-03', '2026-11-29'], zone, night)).toBe(true)
    expect(inDriverWindow(['2026-12-03', undefined], zone, night)).toBe(false)
  })

  it('know a truck by its lines and quantities, never by prices or their order', () => {
    const line = (productId: string, quantity: number) => ({ productId, quantity, name: { en: productId, es: productId }, unit: { en: 'Case', es: 'Caja' } })
    expect(truckKey([line('a', 3), line('b', 2)])).toBe(truckKey([line('b', 2), line('a', 3)]))
    expect(truckKey([line('a', 3)])).not.toBe(truckKey([line('a', 4)]))
    expect(truckKey([line('a', 3), line('b', 0)])).toBe(truckKey([line('a', 3)]))
  })

  it('hear of a run of changes once, five minutes after the last', () => {
    const at = (minutes: number) => new Date(night.getTime() - minutes * 60_000).toISOString()
    const { ready, replaced, waiting } = readyEvents(
      [
        { id: 1, event: 'driver_order_changed', orderId: 'o', createdAt: at(9) },
        { id: 2, event: 'driver_order_changed', orderId: 'o', createdAt: at(6) },
        { id: 3, event: 'order_changed_by_office', orderId: 'o', createdAt: at(6) },
        { id: 4, event: 'driver_order_new', orderId: 'p', createdAt: at(1) },
      ],
      night,
    )
    expect(ready.map((event) => event.id)).toEqual([2, 3, 4])
    expect(replaced.map((event) => event.id)).toEqual([1])
    expect(waiting).toEqual([])
  })
})

describe('an invoice signed in someone’s name', () => {
  const signer: Person = { membershipId: 'ana', role: 'client', language: 'es', email: 'ana@example.com', phone: null, channels: [] }

  it('tells only that person, on what the event has on, and never whoever held the device', () => {
    const recipients = recipientsOf(audience({ event: 'signed_for_you', actorMembershipId: 'driver', people: [signer], available: ['in_app', 'email', 'push'] }))
    expect(recipients.map((recipient) => recipient.channel)).toEqual(['in_app', 'email'])
  })

  it('tells them even when they signed on their own device', () => {
    const recipients = recipientsOf(audience({ event: 'signed_for_you', actorMembershipId: 'ana', people: [signer] }))
    expect(recipients.map((recipient) => recipient.channel)).toEqual(['in_app', 'email'])
  })

  it('tells nobody where the location turned it off', () => {
    const off = (['in_app', 'email'] as const).map((setting): EventValue => ({ side: 'customers', event: 'signed_for_you', setting, value: false }))
    expect(recipientsOf(audience({ event: 'signed_for_you', people: [signer], chain: set([], off) }))).toEqual([])
  })
})
