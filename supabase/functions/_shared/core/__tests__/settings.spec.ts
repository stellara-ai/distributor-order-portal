import { describe, expect, it } from 'vitest'

import { offeredChannelsFor } from '../notifications.ts'
import { channelSwitchesOf, channelValuesFrom, isShown, planChange, resolve, sectionStates, type SettingValues, setupProgress } from '../settings.ts'

const ready: SettingValues['business'] = {
  'business.name': 'Mercado',
  'business.address': ['1 Main St', 'Miami, FL'],
  'business.phone': '+13055550100',
  'business.email': 'office@mercado.example.com',
  'invoices.firstNumber': 1500,
  'deliveries.weekdays': [1, 2, 3, 4, 5, 6],
}

describe('the value in force', () => {
  it('is the location’s, else the client’s, else the business’s, else the default', () => {
    expect(resolve({ business: {} }, 'invoices.waitMinutes')).toBe(2)
    expect(resolve({ business: { 'invoices.waitMinutes': 0 } }, 'invoices.waitMinutes')).toBe(0)
    expect(resolve({ business: { 'history.clientSeesChanges': true }, location: { 'history.clientSeesChanges': false } }, 'history.clientSeesChanges')).toBe(false)
    expect(resolve({ business: { 'signing.clientSigns': false }, client: { 'signing.clientSigns': true } }, 'signing.clientSigns')).toBe(true)
  })

  it('ignores a level the setting cannot be set at', () => {
    // Clients see changes is set per location, never per client.
    expect(resolve({ business: { 'history.clientSeesChanges': true }, client: { 'history.clientSeesChanges': false } }, 'history.clientSeesChanges')).toBe(true)
  })
})

describe('one setting opening others', () => {
  it('shows the first invoice number only with shared numbering, and keeps it while hidden', () => {
    const shared: SettingValues = { business: { 'invoices.firstNumber': 1500 } }
    expect(isShown(shared, 'invoices.firstNumber')).toBe(true)
    const perClient: SettingValues = { business: { ...shared.business, 'invoices.numbering': 'per_client' } }
    expect(isShown(perClient, 'invoices.firstNumber')).toBe(false)
    expect(isShown(perClient, 'invoices.clientPrefix')).toBe(true)
    expect(resolve(perClient, 'invoices.firstNumber')).toBe(1500)
  })

  it('never counts a hidden setting as missing', () => {
    const perClient = sectionStates({ business: { ...ready, 'invoices.firstNumber': undefined, 'invoices.numbering': 'per_client' } }, { officeUsers: 1 })
    expect(perClient.find((state) => state.id === 'invoices')?.missing).toEqual([])
  })
})

describe('the setup card', () => {
  it('counts the sections a business must complete, and names the next thing to do', () => {
    const empty = setupProgress(sectionStates({ business: {} }, { officeUsers: 0 }))
    expect(empty).toEqual({ done: 0, total: 4, next: { section: 'business', key: 'business.name' } })
    const almost = setupProgress(sectionStates({ business: { ...ready, 'deliveries.weekdays': [] } }, { officeUsers: 1 }))
    expect(almost).toEqual({ done: 3, total: 4, next: { section: 'deliveries', key: 'deliveries.weekdays' } })
    expect(setupProgress(sectionStates({ business: ready }, { officeUsers: 1 }))).toEqual({ done: 4, total: 4 })
  })

  it('needs someone in the office', () => {
    expect(setupProgress(sectionStates({ business: ready }, { officeUsers: 0 })).next).toEqual({ section: 'users' })
  })
})

describe('a proposed change', () => {
  const values: SettingValues = { business: ready }

  it('says what changes, what it opens and hides, and asks first when it is about numbering', () => {
    expect(planChange(values, { key: 'invoices.numbering', value: 'per_client' }, 'admin')).toEqual({
      ok: true,
      key: 'invoices.numbering',
      level: 'business',
      from: 'shared',
      to: 'per_client',
      confirm: true,
      opens: ['invoices.clientPrefix'],
      hides: ['invoices.firstNumber'],
    })
    expect(planChange(values, { key: 'invoices.waitMinutes', value: 0 }, 'admin')).toMatchObject({ ok: true, from: 2, to: 0, confirm: false, opens: [], hides: [] })
  })

  it('refuses an unknown setting, a bad value, the wrong level, and one that does not apply', () => {
    expect(planChange(values, { key: 'invoices.color' as never, value: 1 }, 'admin')).toEqual({ ok: false, refusal: 'unknown' })
    expect(planChange(values, { key: 'invoices.waitMinutes', value: 9 }, 'admin')).toEqual({ ok: false, refusal: 'invalid' })
    expect(planChange(values, { key: 'brand.primary', value: 'purple' }, 'admin')).toEqual({ ok: false, refusal: 'invalid' })
    expect(planChange(values, { key: 'brand.background', value: '#333333' }, 'admin')).toEqual({ ok: false, refusal: 'invalid' })
    expect(planChange(values, { key: 'brand.background', value: '#fbf7ef' }, 'admin')).toMatchObject({ ok: true, to: '#fbf7ef' })
    expect(planChange(values, { key: 'invoices.waitMinutes', value: 0, level: 'location' }, 'admin')).toEqual({ ok: false, refusal: 'wrong_level' })
    expect(planChange(values, { key: 'invoices.clientPrefix', value: 'AB', level: 'client' }, 'admin')).toEqual({ ok: false, refusal: 'not_shown' })
  })

  it('clears a brand setting so the default applies again, and nothing else', () => {
    const branded: SettingValues = { business: { ...ready, 'brand.primary': '#1a4d8f' } }
    expect(planChange(branded, { key: 'brand.primary', value: null }, 'admin')).toMatchObject({ ok: true, from: '#1a4d8f', to: undefined })
    expect(planChange(branded, { key: 'business.name', value: null }, 'admin')).toEqual({ ok: false, refusal: 'invalid' })
  })

  it('trims what is typed, and lets a location differ from its business', () => {
    expect(planChange(values, { key: 'business.name', value: '  Mercado Foods  ' }, 'admin')).toMatchObject({ ok: true, to: 'Mercado Foods' })
    expect(planChange(values, { key: 'history.clientSeesChanges', value: false, level: 'location' }, 'admin')).toMatchObject({ ok: true, level: 'location', from: undefined, to: false })
  })
})

describe('channel switches', () => {
  it('by default: email and phone alerts to everyone, texts and WhatsApp to the office and drivers', () => {
    expect(channelSwitchesOf({ business: {} })).toEqual({
      email: { on: true, audiences: ['admin', 'client', 'driver'] },
      push: { on: true, audiences: ['admin', 'client', 'driver'] },
      sms: { on: true, audiences: ['admin', 'driver'] },
      whatsapp: { on: true, audiences: ['admin', 'driver'] },
    })
  })

  it('reads what is kept, leaving out what does not pass', () => {
    expect(channelValuesFrom({ sms: false, 'email.audiences': ['client'], push: 'yes', 'whatsapp.audiences': ['chef'], other: true })).toEqual({ 'channels.sms': false, 'channels.email.audiences': ['client'] })
    expect(channelValuesFrom(null)).toEqual({})
  })

  it('shows who a channel reaches only while it is on, and refuses an unknown or repeated audience', () => {
    expect(planChange({ business: { 'channels.sms': false } }, { key: 'channels.sms.audiences', value: ['admin'] }, 'admin')).toEqual({ ok: false, refusal: 'not_shown' })
    expect(planChange({ business: {} }, { key: 'channels.sms.audiences', value: ['admin', 'admin'] }, 'admin')).toEqual({ ok: false, refusal: 'invalid' })
    expect(planChange({ business: {} }, { key: 'channels.sms.audiences', value: ['chef'] }, 'admin')).toEqual({ ok: false, refusal: 'invalid' })
    expect(planChange({ business: {} }, { key: 'channels.sms', value: false }, 'admin')).toMatchObject({ ok: true, confirm: false, hides: ['channels.sms.audiences'] })
  })
})

describe('offering channels', () => {
  const open = channelSwitchesOf({ business: { 'channels.email.audiences': ['admin'] } })
  it('offers in-app always, and a channel only where the business has it on for the role and the app can send', () => {
    expect(offeredChannelsFor(open, 'admin')).toEqual(['in_app', 'email'])
    expect(offeredChannelsFor(open, 'client')).toEqual(['in_app'])
    expect(offeredChannelsFor(open, 'driver', ['in_app', 'email', 'sms'])).toEqual(['in_app', 'sms'])
    expect(offeredChannelsFor({}, 'admin', ['in_app', 'email'])).toEqual(['in_app'])
  })
})
