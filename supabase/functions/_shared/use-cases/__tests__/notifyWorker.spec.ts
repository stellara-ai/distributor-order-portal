import { beforeEach, describe, expect, it, vi } from 'vitest'

import { channelSwitchesOf } from '../../core/settings.ts'
import { MAX_ATTEMPTS } from '../../core/notifications.ts'
import { type AccountContext, type AskedCandidate, type AskedContext, type Claimed, type EventContext, type Finish, type NotifyStore, type Outgoing, runNotifyWorker, UndeliverableError } from '../notifyWorker.ts'

const now = new Date('2026-11-28T15:00:00Z')
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()

const context = (overrides: Partial<EventContext['audience']> = {}): EventContext => ({
  businessId: 'b',
  channels: channelSwitchesOf({ business: {} }),
  audience: {
    people: [
      { membershipId: 'office', role: 'admin', language: 'en', email: 'office@example.com', phone: null },
      { membershipId: 'chef', role: 'client', language: 'es', email: 'chef@example.com', phone: null },
    ],
    addresses: [],
    locationId: 'loc',
    chain: [{ level: 'business', values: [] }],
    choices: [],
    ...overrides,
  },
  facts: { business: 'Fresh Co', reference: '1035', location: 'Main Kitchen', date: '2026-11-29', invoice: '33' },
  templates: [],
  links: { chef: 'https://order.example.com/order/history?order=1035', office: 'https://order.example.com/office/orders/1035' },
})

let store: NotifyStore
let added: Outgoing[]
let expanded: number[]
let finished: [string, Finish][]
const email = vi.fn(async (message: Claimed) => void message)
const run = () => runNotifyWorker({ store, senders: { email }, now: () => now })

beforeEach(() => {
  vi.resetAllMocks()
  added = []
  expanded = []
  finished = []
  store = {
    pendingEvents: async () => [],
    contextOf: async () => context(),
    add: async (rows) => void added.push(...rows),
    markExpanded: async (ids) => void expanded.push(...ids),
    lateCandidates: async () => [],
    undeliveredCandidates: async () => [],
    overdueCandidates: async () => [],
    checked: async () => new Set<string>(),
    markChecked: async () => undefined,
    claim: async () => [],
    finish: async (id, outcome) => void finished.push([id, outcome]),
    askedCandidates: async () => [],
    told: async () => false,
    orderedOn: async () => false,
    askedContext: async () => askedContext(),
    accountContext: async () => accountContext(),
  }
})

describe('the notification worker', () => {
  it('does nothing when nothing waits', async () => {
    expect(await run()).toEqual({ made: 0, sent: 0, failed: 0, problems: [], gaveUp: [] })
  })

  it('turns a confirmation into the chef’s notifications, in Spanish, linked to the order, once per channel', async () => {
    store.pendingEvents = async () => [{ id: 7, businessId: 'b', event: 'order_confirmed', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'office', details: { action: 'issue_invoice' } }]
    expect((await run()).made).toBe(2)
    expect(added.map((row) => [row.membershipId, row.channel, row.language, row.dedupeKey])).toEqual([
      ['chef', 'in_app', 'es', 'event:7:chef:in_app'],
      ['chef', 'email', 'es', 'event:7:chef:email'],
    ])
    expect(added[1]?.address).toBe('chef@example.com')
    expect(added[0]?.payload).toEqual({
      title: 'Pedido 1035 confirmado',
      body: 'Fresh Co confirmó el pedido 1035 para el dom, 29 de nov. Factura 33.',
      reference: '1035',
      link: 'https://order.example.com/order/history?order=1035',
    })
    expect(expanded).toEqual([7])
  })

  it('sends a signer with no account the signed copy, not a link they could not open', async () => {
    store.pendingEvents = async () => [{ id: 9, businessId: 'b', event: 'signed_for_you', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'office', details: { delivery: 'd1', signed_for: { contact: 'c1' } } }]
    store.contextOf = async () => ({
      ...context({ people: [], addresses: [{ channel: 'email', address: 'rosa@example.com', language: 'es' }] }),
      facts: { business: 'Fresh Co', reference: '1035', location: 'Main Kitchen', date: '2026-11-29', invoice: '33', by: 'Office' },
      signedCopy: 'd1',
    })
    await run()
    expect(added.map((row) => [row.address, row.channel])).toEqual([['rosa@example.com', 'email']])
    expect(added[0]?.payload.attachment).toEqual({ delivery: 'd1' })
    expect(added[0]?.payload.link).toBeUndefined()
    expect(added[0]?.payload.body).toContain('Va adjunta la factura firmada')
  })

  it('tells the location’s people of a signature taken on the business’s device, in the signer’s name', async () => {
    store.pendingEvents = async () => [{ id: 9, businessId: 'b', event: 'signed_for_you', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'office', details: { delivery: 'd1', signed_for: { membership: 'chef', others: true, name: 'Rosa' } } }]
    store.contextOf = async () => ({
      ...context({
        people: [
          { membershipId: 'chef', role: 'client', language: 'en', email: 'chef@example.com', phone: null },
          { membershipId: 'cook', role: 'client', language: 'en', email: 'cook@example.com', phone: null },
        ],
      }),
      facts: { business: 'Fresh Co', reference: '1035', location: 'Main Kitchen', date: '2026-11-29', invoice: '33', by: 'Luis', signer: 'Rosa' },
      signedCopy: 'd1',
    })
    await run()
    const inApp = added.filter((row) => row.channel === 'in_app')
    expect(inApp.map((row) => [row.membershipId, row.payload.title])).toEqual([
      ['chef', 'Invoice 33 signed in your name · order 1035'],
      ['cook', 'Invoice 33 signed by Rosa · order 1035'],
    ])
  })

  it('names the location for a customer with several, and only for them', async () => {
    store.contextOf = async () =>
      context({
        people: [
          { membershipId: 'chef', role: 'client', language: 'es', email: 'chef@example.com', phone: null, manyPlaces: true },
          { membershipId: 'cook', role: 'client', language: 'en', email: 'cook@example.com', phone: null },
        ],
      })
    store.pendingEvents = async () => [{ id: 9, businessId: 'b', event: 'order_confirmed', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'office', details: {} }]
    await run()
    const inApp = added.filter((row) => row.channel === 'in_app')
    expect(inApp.map((row) => [row.membershipId, row.payload.place])).toEqual([
      ['chef', 'Main Kitchen'],
      ['cook', undefined],
    ])
  })

  it('links office events to the office’s order page', async () => {
    store.pendingEvents = async () => [{ id: 8, businessId: 'b', event: 'order_new', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'chef', details: {} }]
    await run()
    expect(added.map((row) => [row.membershipId, row.channel, row.payload.link])).toEqual([['office', 'in_app', 'https://order.example.com/office/orders/1035']])
  })

  it('marks an event done even when it tells nobody', async () => {
    store.pendingEvents = async () => [{ id: 9, businessId: 'b', event: 'order_confirmed', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: null, details: {} }]
    store.contextOf = async () => context({ chain: [{ level: 'business', values: (['in_app', 'email'] as const).map((setting) => ({ side: 'customers' as const, event: 'invoiced' as const, setting, value: false })) }] })
    await run()
    expect(added).toEqual([])
    expect(expanded).toEqual([9])
  })

  it('says how a cancel request was answered', async () => {
    store.pendingEvents = async () => [{ id: 10, businessId: 'b', event: 'cancel_answered', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'office', details: { action: 'keep_order' } }]
    await run()
    expect(added[0]?.payload.title).toBe('Pedido 1035 no cancelado')
  })

  it('answers a kept order on WhatsApp with the not-canceled template, its button to the order', async () => {
    const whatsapp = vi.fn(async (message: Claimed) => void message)
    store.pendingEvents = async () => [{ id: 11, businessId: 'b', event: 'cancel_answered', orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'office', details: { action: 'keep_order' } }]
    store.contextOf = async () =>
      context({
        people: [{ membershipId: 'chef', role: 'client', language: 'es', email: 'chef@example.com', phone: '+13055550100' }],
        chain: [{ level: 'business', values: [{ side: 'customers', event: 'kept', setting: 'whatsapp', value: true }] }],
        choices: [{ membershipId: 'chef', event: 'kept', channel: 'whatsapp', on: true }],
        action: 'keep_order',
      })
    await runNotifyWorker({ store, senders: { email, whatsapp }, now: () => now })
    const sent = added.find((row) => row.channel === 'whatsapp')
    expect(sent).toMatchObject({ address: '+13055550100', payload: { whatsapp: { template: 'cancel_answered_kept', language: 'es', params: ['1035', 'dom, 29 de nov', 'order/history?order=1035'] } } })
  })

  it('holds the office’s changes until the sitting is over, then tells the last only', async () => {
    store.pendingEvents = async () => [
      { id: 1, businessId: 'b', event: 'order_changed_by_office', orderId: 'o', createdAt: minutesAgo(9), actorMembershipId: 'office', details: {} },
      { id: 2, businessId: 'b', event: 'order_changed_by_office', orderId: 'o', createdAt: minutesAgo(6), actorMembershipId: 'office', details: {} },
      { id: 3, businessId: 'b', event: 'order_changed_by_office', orderId: 'p', createdAt: minutesAgo(2), actorMembershipId: 'office', details: {} },
    ]
    // Customers are told of the office's product changes only where the business says (owner, 2026-12-12).
    store.contextOf = async () => context({ chain: [{ level: 'business', values: [{ side: 'customers', event: 'products_changed', setting: 'email', value: true }] }] })
    await run()
    expect(expanded).toEqual([1, 2])
    expect(new Set(added.map((row) => row.dedupeKey.split(':')[1]))).toEqual(new Set(['2']))
  })

  it('tells the office of an order past its cutoff, keyed by the order and its day', async () => {
    store.lateCandidates = async () => [
      { orderId: 'late', deliveryDate: '2026-11-28', cutoff: '15:00', timeZone: 'America/New_York' },
      { orderId: 'fine', deliveryDate: '2026-11-30', cutoff: '15:00', timeZone: 'America/New_York' },
    ]
    const asked: string[] = []
    store.contextOf = async (source) => (asked.push(`${source.event}:${source.orderId}`), context())
    await run()
    expect(asked).toEqual(['order_not_invoiced:late'])
    expect(added.map((row) => row.dedupeKey)).toEqual(['late:late:2026-11-28:office:in_app'])
  })

  it('tells of an order not delivered once its day is over, each looked at once', async () => {
    store.undeliveredCandidates = async () => [
      { orderId: 'late', businessId: 'b', deliveryDate: '2026-11-27', timeZone: 'America/New_York' },
      { orderId: 'today', businessId: 'b', deliveryDate: '2026-11-28', timeZone: 'America/New_York' },
      { orderId: 'seen', businessId: 'b', deliveryDate: '2026-11-27', timeZone: 'America/New_York' },
    ]
    store.checked = async (keys) => new Set(keys.filter((key) => key.includes(':seen:')))
    const marked: string[] = []
    store.markChecked = async (_business, key) => void marked.push(key)
    const asked: string[] = []
    store.contextOf = async (source) => (asked.push(`${source.event}:${source.orderId}`), context())
    await run()
    expect(asked).toEqual(['delivery_late:late', 'driver_delivery_late:late', 'customer_delivery_late:late'])
    expect(marked).toEqual(['delivery_late:late:2026-11-27'])
    // The office in the app; the customers' copy is off at first, and drivers hear only of today's and tomorrow's.
    expect(added.map((row) => row.dedupeKey)).toEqual(['delivery_late:late:2026-11-27:office:in_app'])
  })

  it('tells of an invoice overdue in its first week, then on each week’s day, naming the invoice', async () => {
    store.overdueCandidates = async () => [
      { invoiceId: 'i3', orderId: 'o3', businessId: 'b', daysOverdue: 3, timeZone: 'America/New_York' },
      { invoiceId: 'i9', orderId: 'o9', businessId: 'b', daysOverdue: 9, timeZone: 'America/New_York' },
      { invoiceId: 'i15', orderId: 'o15', businessId: 'b', daysOverdue: 15, timeZone: 'America/New_York' },
    ]
    const marked: string[] = []
    store.markChecked = async (_business, key) => void marked.push(key)
    const asked: string[] = []
    store.contextOf = async (source) => (asked.push(`${source.event}:${String(source.details.invoice)}`), context())
    await run()
    expect(asked).toEqual(['payment_overdue:i3', 'customer_payment_overdue:i3', 'payment_still_overdue:i15', 'customer_payment_still_overdue:i15'])
    expect(marked).toEqual(['payment_overdue:i3', 'payment_still_overdue:2:i15'])
    // Overdue reaches the office in the app; still overdue and the billing contacts' copies start off.
    expect(added.map((row) => row.dedupeKey)).toEqual(['payment_overdue:i3:payment_overdue:i3:office:in_app'])
  })

  it('sends what is due and records it', async () => {
    const message: Claimed = { id: 'n1', businessId: 'b', channel: 'email', address: 'chef@example.com', membershipId: 'chef', language: 'es', payload: { title: 't', body: 'b', reference: '1' }, attempts: 1 }
    store.claim = async () => [message]
    expect((await run()).sent).toBe(1)
    expect(email).toHaveBeenCalledWith(message)
    expect(finished).toEqual([['n1', { status: 'sent' }]])
  })

  it('tries a failed send again later, waiting longer each time, and lets it stop no other', async () => {
    const message = (id: string, attempts: number): Claimed => ({ id, businessId: 'b', channel: 'email', address: 'x@example.com', membershipId: null, language: 'en', payload: { title: 't', body: 'b', reference: '1' }, attempts })
    store.claim = async () => [message('bad', 2), message('good', 1)]
    email.mockImplementation(async (sent) => {
      if (sent.id === 'bad') throw new Error('The email provider did not accept the email (status 502).')
    })
    const result = await run()
    expect(result).toMatchObject({ sent: 1, failed: 1 })
    expect(result.problems).toEqual(['message: The email provider did not accept the email (status 502).'])
    expect(finished[0]).toEqual(['bad', { status: 'failed', error: 'The email provider did not accept the email (status 502).', nextTryAt: '2026-11-28T15:05:00.000Z' }])
    expect(finished[1]).toEqual(['good', { status: 'sent' }])
  })

  it('names a send that failed its last try, so the error tracker hears of it once', async () => {
    const message = (id: string, attempts: number): Claimed => ({ id, businessId: 'b', channel: 'whatsapp', address: '+13055550100', membershipId: null, language: 'en', payload: { title: 't', body: 'b', reference: '1' }, attempts })
    store.claim = async () => [message('early', 2), message('last', MAX_ATTEMPTS)]
    email.mockRejectedValue(new Error('unused'))
    const result = await runNotifyWorker({ store, senders: { whatsapp: async () => { throw new Error('Votel answered 500') } }, now: () => now })
    expect(result.failed).toBe(2)
    expect(result.gaveUp).toEqual(['whatsapp: Votel answered 500'])
  })

  it('skips a send that can never work', async () => {
    store.claim = async () => [{ id: 'n', businessId: 'b', channel: 'email', address: null, membershipId: 'm', language: 'en', payload: { title: 't', body: 'b', reference: '1' }, attempts: 1 }]
    email.mockRejectedValue(new UndeliverableError('No address'))
    await run()
    expect(finished).toEqual([['n', { status: 'skipped', error: 'No address' }]])
  })

  it('claims nothing when no channel beyond the list has a sender', async () => {
    const claim = vi.fn(async () => [])
    store.claim = claim
    await runNotifyWorker({ store, senders: {}, now: () => now })
    expect(claim).not.toHaveBeenCalled()
  })
})

describe('the business’s channel switches', () => {
  const confirmed = async () => [{ id: 8, businessId: 'b', event: 'order_confirmed' as const, orderId: 'o', createdAt: minutesAgo(1), actorMembershipId: 'office', details: {} }]

  it('sends nothing on a channel the business has off, and keeps in-app', async () => {
    store.pendingEvents = confirmed
    store.contextOf = async () => ({ ...context(), channels: channelSwitchesOf({ business: { 'channels.email': false } }) })
    await run()
    expect(added.map((row) => row.channel)).toEqual(['in_app'])
  })
})

describe('telling drivers', () => {
  const lines = [{ productId: 'a', quantity: 3000, name: { en: 'Roma tomatoes', es: 'Tomates roma' }, unit: { en: 'Case', es: 'Caja' } }]
  const driverContext = (driving: Partial<NonNullable<EventContext['driving']>> = {}): EventContext => ({
    ...context({ people: [{ membershipId: 'driver', role: 'driver', language: 'es', email: 'driver@example.com', phone: null }] }),
    facts: { business: 'Fresh Co', reference: '1035', location: 'Main Kitchen', date: '2026-11-28', lines },
    links: { driver: 'https://order.example.com/drive' },
    driving: { days: ['2026-11-28', undefined], timeZone: 'America/New_York', truck: 'a:3000', ...driving },
  })
  const pending = (event: string) => async () => [{ id: 20, businessId: 'b', event: event as 'driver_order_new', orderId: 'o', createdAt: minutesAgo(9), actorMembershipId: 'chef', details: {} }]

  it('tells them of a new order for today, with its lines, in their language, linked to their screen', async () => {
    store.pendingEvents = pending('driver_order_new')
    store.contextOf = async () => driverContext()
    await run()
    expect(added.map((row) => [row.membershipId, row.channel])).toEqual([['driver', 'in_app']])
    expect(added[0]?.payload).toMatchObject({ title: 'Pedido nuevo 1035 · Main Kitchen · sáb, 28 de nov', body: 'Main Kitchen, sáb, 28 de nov:\n3 Caja · Tomates roma', link: 'https://order.example.com/drive', truck: 'a:3000' })
    expect(expanded).toEqual([20])
  })

  it('tells them nothing of an order for later in the week, and marks it done', async () => {
    store.pendingEvents = pending('driver_order_new')
    store.contextOf = async () => driverContext({ days: ['2026-12-02', undefined] })
    await run()
    expect(added).toEqual([])
    expect(expanded).toEqual([20])
  })

  it('sends a driver who turned WhatsApp on the approved template, items on one line, its button to their screen', async () => {
    const whatsapp = vi.fn(async (message: Claimed) => void message)
    const withWhatsApp = (event: 'ordered' | 'changed'): EventContext => {
      const base = driverContext()
      return {
        ...base,
        audience: {
          ...base.audience,
          people: [{ membershipId: 'driver', role: 'driver', language: 'en', email: 'driver@example.com', phone: '+15555550123' }],
          chain: [{ level: 'business', values: [{ side: 'team', event, setting: 'whatsapp', value: true }] }],
          choices: [{ membershipId: 'driver', event, channel: 'whatsapp', on: true }],
        },
      }
    }
    store.pendingEvents = pending('driver_order_new')
    store.contextOf = async () => withWhatsApp('ordered')
    await runNotifyWorker({ store, senders: { email, whatsapp }, now: () => now })
    const sent = added.find((row) => row.channel === 'whatsapp')
    expect(sent).toMatchObject({ address: '+15555550123', payload: { whatsapp: { template: 'driver_order_new', language: 'en', params: ['1035', 'Main Kitchen', 'Sat, Nov 28', '3 Case Roma tomatoes', 'drive'] } } })

    // A change goes by its own template: what changed, then all that goes on the truck now.
    added = []
    store.pendingEvents = pending('driver_order_changed')
    store.contextOf = async () => ({ ...withWhatsApp('changed'), driving: { days: ['2026-11-28', undefined], timeZone: 'America/New_York', truck: 'a:3000', lastTold: 'a:2000' } })
    await runNotifyWorker({ store, senders: { email, whatsapp }, now: () => now })
    const changed = added.find((row) => row.channel === 'whatsapp')
    // Here what changed cannot be named, as in the email: the blank says to see the app, never empty.
    expect(changed).toMatchObject({ payload: { whatsapp: { template: 'driver_order_changed', language: 'en', params: ['1035', 'Main Kitchen', 'Sat, Nov 28', 'see the app', '3 Case Roma tomatoes', 'drive'] } } })
  })

  it('tells them nothing when a change leaves the truck as they were told, such as a price', async () => {
    store.pendingEvents = pending('driver_order_changed')
    store.contextOf = async () => driverContext({ lastTold: 'a:3000' })
    await run()
    expect(added).toEqual([])
    store.contextOf = async () => driverContext({ lastTold: 'a:2000' })
    await run()
    expect(added.map((row) => row.event)).toEqual(['driver_order_changed'])
  })
})

// Saturday 10:00 in New York.
const reminder: AskedCandidate = { event: 'order_reminder', id: 'r1', businessId: 'b', locationId: 'loc', membershipId: 'chef', days: [6], at: '09:30', timeZone: 'America/New_York' }
const favorite: AskedCandidate = { event: 'favorite_ready', id: 'f1', businessId: 'b', locationId: 'loc', name: 'Weekend', days: [6], at: '09:00', timeZone: 'America/New_York', skipped: [] }
const askedContext = (): AskedContext => ({
  businessId: 'b',
  channels: channelSwitchesOf({ business: {} }),
  audience: { ...context().audience, people: [context().audience.people[1]!] },
  facts: { business: 'Fresh Co', reference: '', location: 'Main Kitchen', date: '', favorite: 'Weekend' },
  templates: [],
  link: 'https://order.example.com/order',
})

describe('reminders and favorites ready to send', () => {
  it('reminds the person on their day, in their language, leading to ordering, once per channel', async () => {
    store.askedCandidates = async () => [reminder]
    expect((await run()).made).toBe(2)
    expect(added.map((row) => [row.channel, row.membershipId, row.orderId, row.dedupeKey])).toEqual([
      ['in_app', 'chef', undefined, 'order_reminder:r1:2026-11-28:chef:in_app'],
      ['email', 'chef', undefined, 'order_reminder:r1:2026-11-28:chef:email'],
    ])
    expect(added[1]?.payload).toMatchObject({ title: 'Hora de pedir · Main Kitchen', link: 'https://order.example.com/order', open: 'Pedir ahora' })
  })

  it('tells of a favorite ready to send by its name', async () => {
    store.askedCandidates = async () => [favorite]
    await run()
    expect(added[0]?.payload.title).toBe('Weekend listo para enviar')
  })

  it('tells nothing once the location ordered that day, once told, or for a favorite set aside', async () => {
    store.askedCandidates = async () => [reminder, { ...favorite, skipped: ['2026-11-28'] }]
    store.orderedOn = async () => true
    expect((await run()).made).toBe(0)
    store.orderedOn = async () => false
    store.told = async () => true
    expect((await run()).made).toBe(0)
  })

  it('tells nothing on another day, or two hours after its time', async () => {
    store.askedCandidates = async () => [{ ...reminder, days: [1] }, { ...reminder, at: '08:00' }]
    expect((await run()).made).toBe(0)
  })
})

const accountContext = (): AccountContext => ({
  businessId: 'b',
  channels: channelSwitchesOf({ business: {} }),
  audience: {
    people: [
      { membershipId: 'boss', role: 'admin', language: 'en', email: 'boss@example.com', phone: '+13055550100' },
      { membershipId: 'office', role: 'admin', language: 'es', email: 'office@example.com', phone: null },
    ],
    addresses: [],
    locationId: '',
    chain: [{ level: 'business', values: [] }],
    choices: [],
  },
  facts: { business: 'Fresh Co', reference: '', location: '', date: '', person: 'Ana', role: { en: 'Billing', es: 'Facturación' } },
  templates: [],
  link: 'https://portal.example.com/office/settings/users',
})

describe('the team’s and the account’s steps', () => {
  it('tell whoever manages them, but not whoever did it, in the app and by email, leading to the settings', async () => {
    store.pendingEvents = async () => [
      { id: 30, businessId: 'b', event: 'team_member_added', orderId: null, createdAt: minutesAgo(1), actorMembershipId: 'office', details: { action: 'add_member', entity_id: 'm', name: 'Ana' } },
    ]
    await run()
    expect(added.map((row) => `${row.membershipId} ${row.channel}`).sort()).toEqual(['boss email', 'boss in_app'])
    expect(added[0]?.payload).toMatchObject({ title: 'Ana joined the team', body: 'Ana was added to the Fresh Co team as Billing.', link: 'https://portal.example.com/office/settings/users', open: 'Open settings' })
    expect(added[0]?.orderId).toBeUndefined()
    expect(expanded).toEqual([30])
  })

  it('says a role removed and a key replaced in their own words', async () => {
    store.pendingEvents = async () => [
      { id: 31, businessId: 'b', event: 'role_changed', orderId: null, createdAt: minutesAgo(1), actorMembershipId: 'office', details: { action: 'remove_role', name: 'Helper' } },
      { id: 32, businessId: 'b', event: 'account_key_changed', orderId: null, createdAt: minutesAgo(1), actorMembershipId: null, details: { action: 'replace_business_secret', kind: 'votel_api_key' } },
    ]
    store.accountContext = async (source) => ({
      ...accountContext(),
      facts: { business: 'Fresh Co', reference: '', location: '', date: '', ...(source.event === 'role_changed' ? { role: { en: 'Helper', es: 'Helper' } } : { key: { en: 'Votel API key', es: 'clave API de Votel' } }) },
    })
    await run()
    const titles = new Set(added.filter((row) => row.channel === 'in_app').map((row) => row.payload.title))
    expect(titles).toEqual(new Set(['Role Helper removed', 'Votel API key replaced', 'Se reemplazó: clave API de Votel']))
  })
})
