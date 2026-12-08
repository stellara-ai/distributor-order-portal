import { describe, expect, it } from 'vitest'

import type { EventLevelView } from '@core/events'

import { columnsOf, eventRows, resetOf } from '../events'

const business: EventLevelView = { level: 'business', chain: [{ level: 'business', values: [] }], everyone: { own: null, inherited: false } }

describe('the events grid', () => {
  it('gives the team Goes to and no Show who; the customers Show who and no Goes to', () => {
    expect(columnsOf('team')).toEqual(['page', 'office', 'drivers', 'in_app', 'email', 'sms', 'whatsapp', 'push'])
    expect(columnsOf('customers')).toEqual(['page', 'who', 'in_app', 'email', 'sms', 'whatsapp', 'push'])
  })

  it('lists each side its own events, in order, with the app’s starting values', () => {
    const team = eventRows(business, 'team')
    expect(team.map((row) => row.event)).not.toContain('order_reminder')
    const ordered = team.find((row) => row.event === 'ordered')
    expect(ordered?.cells.find((cell) => cell.setting === 'office')).toEqual({ setting: 'office', value: true, from: 'app' })
    expect(ordered?.own).toBe(false)
    // A reminder has no order page: its cell is not there to set.
    expect(eventRows(business, 'customers').find((row) => row.event === 'order_reminder')?.cells.find((cell) => cell.setting === 'page')).toBeUndefined()
  })

  it('shows a location what it follows, and where from, under its own answers', () => {
    const view: EventLevelView = {
      level: 'location',
      chain: [
        { level: 'business', values: [{ side: 'customers', event: 'delivered', setting: 'email', value: false }] },
        { level: 'client', values: [{ side: 'customers', event: 'delivered', setting: 'sms', value: true }] },
        { level: 'location', values: [{ side: 'customers', event: 'delivered', setting: 'push', value: true }] },
      ],
      everyone: { own: null, inherited: false },
    }
    const delivered = eventRows(view, 'customers').find((row) => row.event === 'delivered')
    const cell = (setting: string) => delivered?.cells.find((item) => item.setting === setting)
    expect(cell('email')).toMatchObject({ value: false, from: 'business' })
    expect(cell('sms')).toMatchObject({ value: true, from: 'client' })
    expect(cell('push')).toMatchObject({ value: true, own: true })
    expect(delivered?.own).toBe(true)
    expect(delivered?.from).toEqual(['client', 'business', 'app'])
  })

  it('resets a row: every own answer back to the level above', () => {
    const view: EventLevelView = { ...business, chain: [{ level: 'business', values: [{ side: 'team', event: 'ordered', setting: 'push', value: false }, { side: 'customers', event: 'ordered', setting: 'push', value: true }] }] }
    const row = eventRows(view, 'team').find((item) => item.event === 'ordered')
    expect(row && resetOf(row, 'team')).toEqual([{ side: 'team', event: 'ordered', setting: 'push', value: null }])
  })
})
