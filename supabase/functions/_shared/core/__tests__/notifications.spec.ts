import { describe, expect, it } from 'vitest'

import { type Audience, chefMayHear, dedupeKey, nextTryAfterMs, pastCutoff, type Person, readyEvents, recipientsOf } from '../notifications.ts'

const office = (id: string, language: 'en' | 'es' = 'en'): Person => ({ membershipId: id, role: 'admin', language, email: `${id}@example.com`, phone: null })
const chef: Person = { membershipId: 'chef', role: 'client', language: 'es', email: 'chef@example.com', phone: '+13055550100' }

const audience = (overrides: Partial<Audience>): Audience => ({
  event: 'order_new',
  actorMembershipId: null,
  people: [],
  addresses: [],
  locationId: 'loc',
  clientSeesChanges: true,
  businessDefaults: [],
  preferences: [],
  allowances: [],
  available: ['in_app', 'email'],
  ...overrides,
})

describe('who hears an office event', () => {
  it('tells every office person in the list, and by the app’s default channels', () => {
    const told = recipientsOf(audience({ event: 'order_new', people: [office('a'), office('b', 'es')] }))
    expect(told).toEqual([
      { membershipId: 'a', channel: 'in_app', language: 'en' },
      { membershipId: 'b', channel: 'in_app', language: 'es' },
    ])
  })

  it('never tells the person who did it', () => {
    expect(recipientsOf(audience({ event: 'order_changed_by_chef', actorMembershipId: 'a', people: [office('a'), office('b')] }))).toEqual([{ membershipId: 'b', channel: 'in_app', language: 'en' }])
  })

  it('keeps every office event in the list, whatever a person turned off', () => {
    const told = recipientsOf(audience({ people: [office('a')], preferences: [{ membershipId: 'a', event: 'order_new', channel: 'in_app', enabled: false }] }))
    expect(told).toEqual([{ membershipId: 'a', channel: 'in_app', language: 'en' }])
  })

  it('adds a channel a person turned on, and one the business turned on for everyone', () => {
    const told = recipientsOf(audience({
      people: [office('a'), office('b')],
      preferences: [{ membershipId: 'a', event: 'order_new', channel: 'email', enabled: true }],
    }))
    expect(told).toContainEqual({ membershipId: 'a', address: 'a@example.com', channel: 'email', language: 'en' })
    expect(told.filter((recipient) => recipient.channel === 'email')).toHaveLength(1)

    const everyone = recipientsOf(audience({ people: [office('a'), office('b')], businessDefaults: [{ event: 'order_new', role: 'admin', channel: 'email', enabled: true }] }))
    expect(everyone.filter((recipient) => recipient.channel === 'email')).toHaveLength(2)
  })

  it('sends only on channels the sender has', () => {
    const told = recipientsOf(audience({ event: 'cancel_requested', people: [office('a')] }))
    expect(told.map((recipient) => recipient.channel)).toEqual(['in_app'])
    const withPush = recipientsOf(audience({ event: 'cancel_requested', people: [office('a')], available: ['in_app', 'push'] }))
    expect(withPush.map((recipient) => recipient.channel)).toEqual(['in_app', 'push'])
  })

  it('tells no driver or chef of an office event', () => {
    expect(recipientsOf(audience({ people: [chef, { ...office('d'), role: 'driver' }] }))).toEqual([])
  })
})

describe('who hears a chef event', () => {
  const confirmed = (overrides: Partial<Audience> = {}) => audience({ event: 'order_confirmed', people: [chef], ...overrides })

  it('tells the chef who placed it, in their language, in the list and by email', () => {
    expect(recipientsOf(confirmed())).toEqual([
      { membershipId: 'chef', channel: 'in_app', language: 'es' },
      { membershipId: 'chef', address: 'chef@example.com', channel: 'email', language: 'es' },
    ])
  })

  it('lets the chef unsubscribe a channel', () => {
    const told = recipientsOf(confirmed({ preferences: [{ membershipId: 'chef', event: 'order_confirmed', channel: 'email', enabled: false }] }))
    expect(told.map((recipient) => recipient.channel)).toEqual(['in_app'])
  })

  it('tells nobody of an event the business does not allow, the location’s answer winning', () => {
    expect(recipientsOf(confirmed({ allowances: [{ locationId: null, event: 'order_confirmed', allowed: false }] }))).toEqual([])
    const allowedHere = confirmed({ allowances: [{ locationId: null, event: 'order_confirmed', allowed: false }, { locationId: 'loc', event: 'order_confirmed', allowed: true }] })
    expect(recipientsOf(allowedHere)).toHaveLength(2)
    expect(recipientsOf(confirmed({ allowances: [{ locationId: 'loc', event: 'order_confirmed', allowed: false }] }))).toEqual([])
  })

  it('never offers "changed by the office" where the location hides changes', () => {
    expect(chefMayHear('order_changed_by_office', 'loc', [], false)).toBe(false)
    expect(chefMayHear('order_changed_by_office', 'loc', [], true)).toBe(true)
    expect(chefMayHear('order_confirmed', 'loc', [], false)).toBe(true)
  })

  it('also tells the location’s addresses on the channels on by default, each in its language, once', () => {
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
    const told = recipientsOf(confirmed({ people: [{ ...chef, phone: null }], available: ['sms'], businessDefaults: [{ event: 'order_confirmed', role: 'client', channel: 'sms', enabled: true }] }))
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
