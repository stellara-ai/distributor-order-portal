import { beforeEach, describe, expect, it, vi } from 'vitest'

import { noDeliveryTimes } from '../../core/delivery.ts'
import type { PastOrder } from '../../core/order.ts'
import { RefusedError } from '../../core/orderInput.ts'
import { sendKey } from '../../core/scheduledSends.ts'
import type { ChefOrderStore, ChefSave } from '../chefOrders.ts'
import { answerScheduledSend, runScheduledSends, type ScheduledSendStore, type SendAnswerStore, type SendCandidate, type SendRecord, type Tell } from '../scheduledSends.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const favorite = id(1)
const kitchen = id(2)
const milk = id(11)
const eggs = id(12)
const ana = id(21)
const sendId = id(31)

// Wednesday 2026-12-09 in Miami; LAMO delivers Monday to Friday, ordering closes at 6 PM the day before.
const at = (time: string, day = '2026-12-09') => () => new Date(`${day}T${time}:00-05:00`)

const candidate = (over: Partial<SendCandidate> = {}): SendCandidate => ({
  id: favorite,
  businessId: id(3),
  locationId: kitchen,
  name: 'Weekday',
  lines: [
    { productId: milk, quantity: 2000 },
    { productId: eggs, quantity: 1000 },
  ],
  days: [3],
  at: '09:00',
  timeZone: 'America/New_York',
  cutoff: '18:00',
  deliveryWeekdays: [1, 2, 3, 4, 5],
  allowed: true,
  setBy: { userId: ana, name: 'Ana' },
  told: true,
  skipped: [],
  sends: [],
  ...over,
})

const order = (reference: string): PastOrder => ({
  reference,
  locationId: kitchen,
  placedBy: { name: 'Ana', email: 'ana@example.com' },
  sentAt: '2026-12-09T14:00:00Z',
  deliveryDate: '2026-12-10',
  status: 'sent',
  revision: 1,
  note: '',
  lines: [],
  requests: [],
})

let saves: ChefSave[]
let records: { day: string; record: SendRecord }[]
let told: { event: string; key: string; facts: Record<string, unknown> }[]
let orders: ChefOrderStore
let mayOrder: boolean

const chefStore = (): ChefOrderStore => ({
  place: vi.fn(async () => (mayOrder ? { person: { name: 'Ana', email: 'ana@example.com' }, today: '2026-12-09', deliveryWeekdays: [1, 2, 3, 4, 5] as const, deliveryTimes: noDeliveryTimes } : undefined)) as ChefOrderStore['place'],
  products: async (_location, ids) =>
    [
      { productId: milk, name: { en: 'Milk', es: 'Leche' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 1250 },
      { productId: eggs, name: { en: 'Eggs', es: 'Huevos' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 3000 },
    ].filter((product) => ids.includes(product.productId)),
  order: async (_location, reference) => order(reference),
  submitted: async () => undefined,
  save: async (save) => {
    saves.push(save)
    return '1050'
  },
})

const sendStore = (list: SendCandidate[], check: { existing?: string; gone: number } = { gone: 0 }) =>
  ({
    candidates: vi.fn(async () => list),
    check: vi.fn(async () => check),
    record: vi.fn(async (_candidate, day, record) => {
      records.push({ day, record })
      return sendId
    }),
    asked: vi.fn(async () => undefined),
    ordersAs: vi.fn(() => orders),
    markOrder: vi.fn(async () => undefined),
    markTold: vi.fn(async () => undefined),
  }) satisfies ScheduledSendStore

const tell: Tell = async (event, _candidate, key, facts) => {
  told.push({ event, key, facts })
  return [{ membershipId: id(41), channels: ['in_app', 'email'] }]
}

beforeEach(() => {
  saves = []
  records = []
  told = []
  mayOrder = true
  orders = chefStore()
})

describe('the clock, for a favorite that sends on its own', () => {
  it('tells everyone it goes, once, an hour before its time, and keeps whom it told', async () => {
    const store = sendStore([candidate()])
    await runScheduledSends({ store, tell, now: at('08:05') })
    expect(records).toEqual([{ day: '2026-12-09', record: { status: 'heads_up', deliveryDate: '2026-12-10' } }])
    expect(told).toEqual([{ event: 'favorite_heads_up', key: `favorite_heads_up:${favorite}:2026-12-09`, facts: { date: '2026-12-10', sendId } }])
    expect(store.asked).toHaveBeenCalledWith(sendId, [{ membershipId: id(41), channels: ['in_app', 'email'] }])
    expect(saves).toEqual([])
  })

  it('sends at its time in the name of whoever set it, with a key that makes a second send the same order', async () => {
    const store = sendStore([candidate({ sends: [{ id: sendId, day: '2026-12-09', status: 'heads_up', deliveryDate: '2026-12-10' }] })])
    const result = await runScheduledSends({ store, tell, now: at('09:00') })
    expect(result).toEqual({ sent: 1, held: 0, problems: [] })
    expect(store.ordersAs).toHaveBeenCalledWith(ana)
    expect(saves).toHaveLength(1)
    expect(saves[0]).toMatchObject({ action: 'submit_order', locationId: kitchen, submitKey: await sendKey(favorite, '2026-12-09'), order: { deliveryDate: '2026-12-10' } })
    // The day's prices, from the business.
    expect(saves[0]?.order.lines.map((line) => line.unitPrice)).toEqual([1250, 3000])
    expect(records).toEqual([{ day: '2026-12-09', record: { status: 'sent', deliveryDate: '2026-12-10', reference: '1050' } }])
    expect(store.markOrder).toHaveBeenCalledWith(kitchen, '1050', sendId)
  })

  it('holds and asks when the location already has an order for that day', async () => {
    const store = sendStore([candidate({ sends: [{ id: sendId, day: '2026-12-09', status: 'heads_up', deliveryDate: '2026-12-10' }] })], { existing: '1049', gone: 0 })
    const result = await runScheduledSends({ store, tell, now: at('09:00') })
    expect(result.held).toBe(1)
    expect(saves).toEqual([])
    expect(records).toEqual([{ day: '2026-12-09', record: { status: 'held', reason: 'already_ordered', deliveryDate: '2026-12-10', existing: '1049' } }])
    expect(told).toEqual([{ event: 'favorite_held', key: `favorite_held:${favorite}:2026-12-09`, facts: { date: '2026-12-10', reference: '1049', sendId } }])
    expect(store.asked).toHaveBeenCalled()
  })

  it('holds and asks when a product in it is no longer sold', async () => {
    const store = sendStore([candidate()], { gone: 1 })
    await runScheduledSends({ store, tell, now: at('09:10') })
    expect(saves).toEqual([])
    expect(records[0]?.record).toMatchObject({ status: 'held', reason: 'product_gone' })
    expect(told[0]?.facts).toMatchObject({ variant: 'gone' })
  })

  it('holds and asks when whoever set it may no longer order there', async () => {
    mayOrder = false
    const store = sendStore([candidate()])
    await runScheduledSends({ store, tell, now: at('09:10') })
    expect(records[0]?.record).toMatchObject({ status: 'held', reason: 'cannot_order' })
    expect(told[0]?.facts).toMatchObject({ variant: 'person' })
  })

  it('an order it sent on a run that stopped before keeping it is that send, not one already there', async () => {
    orders = { ...chefStore(), submitted: async () => order('1050') }
    const store = sendStore([candidate()], { existing: '1050', gone: 0 })
    await runScheduledSends({ store, tell, now: at('09:01') })
    expect(saves).toEqual([])
    expect(store.check).not.toHaveBeenCalled()
    expect(records[0]?.record).toEqual({ status: 'sent', deliveryDate: '2026-12-10', reference: '1050' })
  })

  it('waits on a held send until ordering closes, then records it as not sent with no answer and says so', async () => {
    const held = candidate({ sends: [{ id: sendId, day: '2026-12-09', status: 'held', deliveryDate: '2026-12-10' }] })
    await runScheduledSends({ store: sendStore([held]), tell, now: at('17:59') })
    expect(records).toEqual([])
    await runScheduledSends({ store: sendStore([held]), tell, now: at('18:00') })
    expect(records).toEqual([{ day: '2026-12-09', record: { status: 'not_sent', reason: 'no_answer', deliveryDate: '2026-12-10' } }])
    expect(told[0]).toMatchObject({ event: 'favorite_not_sent', facts: { variant: 'unanswered' } })
  })

  it("closes Friday's held send at Sunday's cutoff for Monday, though Sunday is not one of its days", async () => {
    const friday = candidate({ days: [5], sends: [{ id: sendId, day: '2026-12-11', status: 'held', deliveryDate: '2026-12-14' }] })
    await runScheduledSends({ store: sendStore([friday]), tell, now: at('12:00', '2026-12-13') })
    expect(records).toEqual([])
    await runScheduledSends({ store: sendStore([friday]), tell, now: at('18:00', '2026-12-13') })
    expect(records).toEqual([{ day: '2026-12-11', record: { status: 'not_sent', reason: 'no_answer', deliveryDate: '2026-12-14' } }])
  })

  it('never asks at a hard stop: past the cutoff is recorded and told; Not today is recorded quietly', async () => {
    const lateStore = sendStore([candidate({ at: '17:30' })])
    await runScheduledSends({ store: lateStore, tell, now: at('18:05') })
    expect(records[0]?.record).toMatchObject({ status: 'not_sent', reason: 'cutoff_passed' })
    expect(told.map((notice) => notice.facts.variant)).toEqual(['late'])
    expect(saves).toEqual([])

    records = []
    told = []
    await runScheduledSends({ store: sendStore([candidate({ skipped: ['2026-12-09'] })]), tell, now: at('08:30') })
    expect(records[0]?.record).toMatchObject({ status: 'not_sent', reason: 'not_today' })
    expect(told).toEqual([])
  })

  it('records a send told of as not sent once the business turns it off, without telling', async () => {
    const off = candidate({ allowed: false, sends: [{ id: sendId, day: '2026-12-09', status: 'heads_up', deliveryDate: '2026-12-10' }] })
    await runScheduledSends({ store: sendStore([off]), tell, now: at('09:00') })
    expect(records[0]?.record).toMatchObject({ status: 'not_sent', reason: 'turned_off' })
    expect(told).toEqual([])
    expect(saves).toEqual([])
  })

  it('tells everyone once that it now sends on its own, and who set it', async () => {
    const store = sendStore([candidate({ told: false })])
    await runScheduledSends({ store, tell, now: at('03:00') })
    expect(told.map((notice) => notice.event)).toEqual(['favorite_auto_on'])
    expect(store.markTold).toHaveBeenCalledWith(favorite)
  })

  it('a problem with one favorite does not stop the others', async () => {
    const store = sendStore([candidate({ id: id(5) }), candidate()])
    store.record.mockRejectedValueOnce(new Error('down'))
    const result = await runScheduledSends({ store, tell, now: at('08:05') })
    expect(result.problems).toEqual([`${id(5)}: down`])
    expect(records).toHaveLength(1)
  })
})

describe("a person's answer to a send", () => {
  const answers = (status: 'heads_up' | 'held' | 'sent' | 'not_sent', features = { favorites: true }) =>
    ({
      send: vi.fn(async () => ({ id: sendId, locationId: kitchen, favoriteId: favorite, day: '2026-12-09', deliveryDate: '2026-12-10', status, lines: candidate().lines })),
      features: vi.fn(async () => ({ favorites: features.favorites, reminders: true, schedules: true, autoSend: true, pictureView: true, suggestFavorites: true })),
      answer: vi.fn(async (_id: string, answer: string) => (answer === 'send' ? 'sent' : 'not_sent') as 'sent' | 'not_sent'),
    }) satisfies SendAnswerStore

  it('"Send it" sends a held one as the person\'s own order for its day, then keeps it with the send', async () => {
    const store = answers('held')
    const result = await answerScheduledSend(store, orders, { id: sendId, answer: 'send' })
    expect(result).toEqual({ id: sendId, status: 'sent', reference: '1050' })
    expect(saves[0]).toMatchObject({ submitKey: await sendKey(favorite, '2026-12-09'), order: { deliveryDate: '2026-12-10' } })
    expect(store.answer).toHaveBeenCalledWith(sendId, 'send', '1050')
  })

  it('"Send it" leaves out what the business no longer sells', async () => {
    orders = { ...chefStore(), products: async (_location, ids) => (await chefStore().products(kitchen, ids)).filter((product) => product.productId === milk) }
    await answerScheduledSend(answers('held'), orders, { id: sendId, answer: 'send' })
    expect(saves[0]?.order.lines.map((line) => line.productId)).toEqual([milk])
  })

  it('"Send it" is refused once the send is over, or where the business turned favorites off', async () => {
    await expect(answerScheduledSend(answers('not_sent'), orders, { id: sendId, answer: 'send' })).rejects.toMatchObject({ refusal: 'stale' })
    await expect(answerScheduledSend(answers('held', { favorites: false }), orders, { id: sendId, answer: 'send' })).rejects.toMatchObject({ refusal: 'not_allowed' })
    expect(saves).toEqual([])
  })

  it.each(['dont_send', 'stop', 'stop_schedule'] as const)('"%s" is kept as said, whatever the business allows', async (answer) => {
    const store = answers('held', { favorites: false })
    expect(await answerScheduledSend(store, orders, { id: sendId, answer })).toEqual({ id: sendId, status: 'not_sent' })
    expect(store.answer).toHaveBeenCalledWith(sendId, answer)
    expect(saves).toEqual([])
  })

  it("refuses a send the person cannot see, and an answer that is not one", async () => {
    const store = answers('held')
    store.send.mockResolvedValueOnce(undefined as never)
    await expect(answerScheduledSend(store, orders, { id: sendId, answer: 'stop' })).rejects.toBeInstanceOf(RefusedError)
    await expect(answerScheduledSend(answers('held'), orders, { id: sendId, answer: 'maybe' })).rejects.toBeInstanceOf(RefusedError)
  })
})
