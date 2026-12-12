import { describe, expect, it } from 'vitest'

import { appStart, cellOf, type EventChain, eventDefinitions, eventOfStep, eventsOf, hasSetting, orderEvents, personEvents, personHears, resolve } from '../events'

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
    expect(appStart('credit', 'customers', 'email')).toBe(false)
    // The safe steps only (owner, 2026-12-12): what the customer does not see, it is not told of either.
    for (const event of ['products_changed', 'invoice_voided', 'invoice_corrected', 'credit', 'credit_voided'] as const) {
      expect(appStart(event, 'customers', 'page')).toBe(false)
      expect(appStart(event, 'customers', 'email')).toBe(false)
      expect(appStart(event, 'customers', 'in_app')).toBe(false)
    }
    expect(appStart('day_changed', 'customers', 'page')).toBe(true)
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

describe('the database agrees', () => {
  it('starts the order page and Show who as the app does, and maps the same steps', async () => {
    const { readFileSync, readdirSync } = await import('node:fs')
    const folder = new URL('../../../../migrations/', import.meta.url)
    // Each function as the newest migration that writes it.
    const newest = (name: string) =>
      readdirSync(folder)
        .filter((file) => file.endsWith('.sql'))
        .sort()
        .map((file) => readFileSync(new URL(file, folder), 'utf8'))
        .filter((text) => text.includes(`function private.${name}(`))
        .at(-1) ?? ''
    // The order page is off for customers only for these; Show who is always off at first.
    const off = /p_side = 'customers' and p_event in \(([^)]*)\) then false/.exec(newest('event_start'))?.[1]?.match(/'([a-z_]+)'/g)?.map((word) => word.slice(1, -1))
    const customerPages = eventDefinitions.filter((definition) => hasSetting(definition.key, 'customers', 'page'))
    expect(customerPages.map((definition) => appStart(definition.key, 'customers', 'page'))).toEqual(customerPages.map((definition) => !off?.includes(definition.key)))
    const teamPages = eventDefinitions.filter((definition) => hasSetting(definition.key, 'team', 'page'))
    expect(teamPages.every((definition) => appStart(definition.key, 'team', 'page'))).toBe(true)
    expect(eventDefinitions.some((definition) => appStart(definition.key, 'customers', 'who'))).toBe(false)
    for (const definition of eventDefinitions) for (const step of definition.steps) expect(newest('event_of_step')).toMatch(new RegExp(`'${step}'[^\\n]*then '${definition.key}'`))
  })
})

describe("a person's events", () => {
  it('lists only the events with a channel on, and how each stands', () => {
    const rows = personEvents('team', 'drivers', [[{ level: 'business', values: [] }]], [{ event: 'ordered', channel: 'push', on: true }])
    const ordered = rows.find((row) => row.event === 'ordered')
    expect(ordered?.goesToYou).toBe(true)
    expect(ordered?.channels.find((channel) => channel.channel === 'push')).toEqual({ channel: 'push', allowed: true, on: true, own: true })
    expect(ordered?.channels.find((channel) => channel.channel === 'email')).toEqual({ channel: 'email', allowed: false, on: false })
    expect(rows.map((row) => row.event)).not.toContain('payment')
  })

  it('shows the team’s and the account’s only to whoever manages them, as going to them', () => {
    const chains: EventChain[] = [[{ level: 'business', values: [] }]]
    const without = personEvents('team', 'office', chains, []).map((row) => row.event)
    expect(without).not.toContain('team_member_added')
    expect(without).not.toContain('account_key_changed')
    const manager = personEvents('team', 'office', chains, [], ['team.manage'])
    expect(manager.find((row) => row.event === 'team_member_added')?.goesToYou).toBe(true)
    expect(manager.map((row) => row.event)).not.toContain('messaging_changed')
    expect(hasSetting('team_member_added', 'team', 'office')).toBe(false)
    expect(hasSetting('ordered', 'team', 'office')).toBe(true)
  })

  it('lets a person see an event that does not go to their group', () => {
    const rows = personEvents('team', 'office', [[{ level: 'business', values: [] }]], [])
    const moved = rows.find((row) => row.event === 'day_changed')
    expect(moved?.goesToYou).toBe(false)
    expect(moved?.channels.every((channel) => !channel.on)).toBe(true)
  })

  it('takes an event on at any of a customer’s locations', () => {
    const off: EventChain = [{ level: 'business', values: [{ side: 'customers', event: 'delivered', setting: 'email', value: false }] }]
    const on: EventChain = [...off, { level: 'location', values: [{ side: 'customers', event: 'delivered', setting: 'email', value: true }] }]
    expect(personEvents('customers', undefined, [off], []).find((row) => row.event === 'delivered')?.channels.find((channel) => channel.channel === 'email')?.on).toBe(false)
    expect(personEvents('customers', undefined, [off, on], []).find((row) => row.event === 'delivered')?.channels.find((channel) => channel.channel === 'email')?.on).toBe(true)
  })
})

describe('notices to billing contacts', () => {
  it('never lists an invoice’s notice in a customer’s own choices, even with its channels on', () => {
    const chain = [{ level: 'business' as const, values: [{ side: 'customers' as const, event: 'payment_overdue' as const, setting: 'email' as const, value: true }] }]
    expect(personEvents('customers', undefined, [chain], []).map((row) => row.event)).not.toContain('payment_overdue')
    expect(personEvents('team', 'office', [chain], []).map((row) => row.event)).toContain('payment_overdue')
  })
})
