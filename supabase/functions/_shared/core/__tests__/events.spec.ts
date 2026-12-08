import { describe, expect, it } from 'vitest'

import { appStart, cellOf, type EventChain, eventDefinitions, eventOfStep, eventsOf, hasSetting, orderEvents, personHears, resolve } from '../events'

describe('the events', () => {
  it('lists every event once, in order', () => {
    expect(eventDefinitions.map((definition) => definition.key)).toEqual([...orderEvents])
  })

  it('gives each audit action one event at most', () => {
    const steps = eventDefinitions.flatMap((definition) => definition.steps)
    expect(new Set(steps).size).toBe(steps.length)
    expect(eventOfStep('edit_line')).toBe('products_changed')
    expect(eventOfStep('reissue_invoice')).toBe('invoice_corrected')
    expect(eventOfStep('payment_reversed')).toBe('payment_taken_off')
    expect(eventOfStep('nothing')).toBeUndefined()
  })

  it('lists for each side only the events that reach it', () => {
    expect(eventsOf('team').map((definition) => definition.key)).not.toContain('signed_for_you')
    expect(eventsOf('team').map((definition) => definition.key)).toContain('not_invoiced')
    expect(eventsOf('customers').map((definition) => definition.key)).not.toContain('not_invoiced')
    expect(eventsOf('customers').map((definition) => definition.key)).toContain('order_reminder')
  })

  it('has an order page only for what the history shows, and Show who only for customers', () => {
    expect(hasSetting('ordered', 'customers', 'page')).toBe(true)
    expect(hasSetting('order_reminder', 'customers', 'page')).toBe(false)
    expect(hasSetting('ordered', 'team', 'who')).toBe(false)
    expect(hasSetting('ordered', 'customers', 'who')).toBe(true)
    expect(hasSetting('ordered', 'customers', 'office')).toBe(false)
    expect(hasSetting('ordered', 'team', 'drivers')).toBe(true)
    expect(hasSetting('signed_for_you', 'team', 'email')).toBe(false)
  })

  it('starts as the plan says: money and the taken-back invoice notify nobody', () => {
    for (const event of ['payment', 'payment_taken_off', 'invoice_undone'] as const)
      for (const channel of ['in_app', 'email', 'push'] as const) {
        expect(appStart(event, 'team', channel)).toBe(false)
        expect(appStart(event, 'customers', channel)).toBe(false)
      }
    expect(appStart('ordered', 'team', 'drivers')).toBe(true)
    expect(appStart('ordered', 'customers', 'in_app')).toBe(false)
    expect(appStart('invoiced', 'customers', 'email')).toBe(true)
    expect(appStart('credit', 'customers', 'email')).toBe(true)
    expect(appStart('payment', 'customers', 'page')).toBe(false)
    expect(appStart('ordered', 'customers', 'who')).toBe(false)
  })
})

describe('the levels', () => {
  const chain: EventChain = [
    { level: 'business', values: [{ side: 'customers', event: 'invoiced', setting: 'email', value: false }] },
    { level: 'client', values: [{ side: 'customers', event: 'delivered', setting: 'email', value: false }] },
    { level: 'location', values: [{ side: 'customers', event: 'delivered', setting: 'email', value: true }] },
  ]

  it('takes the nearest level that answered, else the app', () => {
    expect(resolve(chain, 'customers', 'invoiced', 'email')).toEqual({ value: false, from: 'business' })
    expect(resolve(chain, 'customers', 'delivered', 'email')).toEqual({ value: true, from: 'location' })
    expect(resolve(chain.slice(0, 2), 'customers', 'delivered', 'email')).toEqual({ value: false, from: 'client' })
    expect(resolve(chain, 'customers', 'invoiced', 'in_app')).toEqual({ value: true, from: 'app' })
  })

  it('keeps sides apart', () => {
    expect(resolve(chain, 'team', 'invoiced', 'email')).toEqual({ value: false, from: 'app' })
  })

  it("shows a level's own answer over what it follows", () => {
    expect(cellOf(chain, 'customers', 'delivered', 'email')).toEqual({ own: true, inherited: { value: false, from: 'client' }, value: true })
    expect(cellOf(chain.slice(0, 2), 'customers', 'invoiced', 'email')).toEqual({ inherited: { value: false, from: 'business' }, value: false })
  })
})

describe('a person', () => {
  it('hears nothing on a channel the level has off, whatever they chose', () => {
    expect(personHears(false, 'email', true, true)).toBe(false)
  })

  it('hears In-app and Email when it goes to them, until they turn it off', () => {
    expect(personHears(true, 'email', true)).toBe(true)
    expect(personHears(true, 'in_app', true, false)).toBe(false)
  })

  it('hears SMS, WhatsApp and Push only once they turn them on', () => {
    expect(personHears(true, 'push', true)).toBe(false)
    expect(personHears(true, 'push', true, true)).toBe(true)
  })

  it('may take an event that does not go to them', () => {
    expect(personHears(true, 'email', false)).toBe(false)
    expect(personHears(true, 'email', false, true)).toBe(true)
  })
})
