// @vitest-environment happy-dom
import { featuresInForce } from '@core/customerFeatures'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { noDeliveryTimes } from '@core/delivery'

import type { OrderingSource } from '../../../data/source'
import type { OrderSubmission, PastOrder } from '../../../model'

/*
 * What happens to an order when Send gets no answer. The order must never be lost, sent
 * twice, or changed while nobody knows whether the office has it.
 */

enableAutoUnmount(afterEach)

/** A call the test answers when it chooses. */
function pending<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

/** What the device keeps between visits. Node's own localStorage needs a file to work. */
function memoryStorage() {
  const items = new Map<string, string>()
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

function sentOrder(submitted: Pick<OrderSubmission, 'locationId'>): PastOrder {
  return {
    reference: '1051',
    locationId: submitted.locationId,
    placedBy: { name: 'Ana Ruiz', email: 'ana@example.com' },
    sentAt: '2026-11-25T15:00:00Z',
    deliveryDate: '2026-11-26',
    status: 'sent',
    revision: 1,
    lines: [],
    requests: [],
    note: '',
  }
}

/** The ordering screens as the app runs them, on a source and a connection the test controls. */
async function openApp() {
  // The modules are loaded afresh, as when the app is opened.
  vi.resetModules()
  const [{ orderingSourceKey }, { connectionKey }, { useOrder }, { useResolveSends, useSendState }, { useSendOrder }, { useDraftStore }] = await Promise.all([
    import('../../../data/source'),
    import('@/shared/connection'),
    import('../useOrder'),
    import('../sendState'),
    import('../../../data/queries'),
    import('../../../state/draft'),
  ])

  const submitOrder = vi.fn<OrderingSource['submitOrder']>()
  const findSubmitted = vi.fn<OrderingSource['findSubmitted']>()
  const source: OrderingSource = {
    key: 'test',
    signatureLink: async (path) => path,
    orderHistory: async () => null,
    invoiceLink: async (path) => path,
    locationMoney: async () => null,
    exportForCustomer: async () => 0,
    getFavorites: async () => ({ favorites: [], skips: [], reminder: null, timeZone: 'America/New_York', sends: [] }),
    saveFavorite: async () => undefined,
    setFavorite: async () => undefined,
    setFavoriteLines: async () => undefined,
    removeFavorite: async () => undefined,
    skipFavorite: async () => undefined,
    setAutoSend: async () => undefined,
    answerSend: async () => undefined,
    setReminder: async () => undefined,
    setProductLook: async () => undefined,
    getSession: async () => ({
        person: { name: 'Ana', email: 'ana@example.com' },
      locations: [
        { id: 'kitchen', name: 'Main kitchen', clientName: 'The hospital group' },
        { id: 'cafeteria', name: 'Staff cafeteria', clientName: 'The hospital group' },
      ],
      deliveryWeekdays: [0, 1, 2, 3, 4, 5, 6],
      deliveryTimes: noDeliveryTimes,
      today: '2026-11-25',
      cutoff: null,
      productLook: 'list' as const,
      features: featuresInForce({}),
    }),
    getCatalog: async () => ({
      categories: [{ id: 'dairy', name: { en: 'Dairy', es: 'Lácteos' } }],
      products: [{ id: 'milk', categoryId: 'dairy', name: { en: 'Whole milk', es: 'Leche entera' }, unit: { en: 'Gallon', es: 'Galón' }, unitPrice: 419 }],
    }),
    getUsual: async () => [],
    getHistory: async () => [],
    locationOfOrder: async () => null,
    submitOrder,
    changeOrder: async () => Promise.reject(new Error('not used here')),
    askToCancel: async () => Promise.reject(new Error('not used here')),
    findSubmitted,
  }

  const online = ref(true)
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'order-review', component: { render: () => h('div') } },
      { path: '/sent/:reference', name: 'order-sent', component: { render: () => h('div') } },
    ],
  })
  await router.push('/')
  const queryClient = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false }, mutations: { networkMode: 'always' } } })

  /** One ordering screen: its frame settles sends, as `OrderLayout` does, and its button sends, as Review does. */
  function openScreen() {
    const Screen = defineComponent({
      setup() {
        const order = useOrder()
        const send = useSendState(order)
        useResolveSends(send)
        const submit = useSendOrder()
        function press() {
          const key = order.draftKey.value
          const draft = order.draft.value
          if (!key || !draft || send.locked.value) return
          send.begin(key)
          submit.mutate(
            { submitKey: draft.submitKey, locationId: 'kitchen', deliveryDate: '2026-11-26', deliveryTime: null, note: '', lines: [{ productId: 'milk', quantity: 2000 }], requests: [] },
            {
              onSuccess: (sent) => {
                order.drafts.clear(key)
                void router.replace({ name: 'order-sent', params: { reference: sent.reference } })
              },
            },
          )
        }
        return { order, send, press }
      },
      render: () => h('div'),
    })
    return mount(Screen, {
      global: {
        plugins: [pinia, router, [VueQueryPlugin, { queryClient }]],
        provide: { [orderingSourceKey as symbol]: source, [connectionKey as symbol]: online },
      },
    })
  }

  return { openScreen, submitOrder, findSubmitted, online, router, drafts: useDraftStore() }
}

/** The app with two gallons of milk in the order, on one screen. */
async function withOrder() {
  const app = await openApp()
  const screen = app.openScreen()
  await flushPromises()
  app.drafts.setQuantity('kitchen', 'milk', 2000)
  return { ...app, screen, submitKey: app.drafts.draftFor('kitchen').submitKey }
}

const state = (screen: { vm: { send: { state: { value: string } } } }) => screen.vm.send.state.value
const lost = new Error('The connection dropped')

describe('a send whose answer is lost', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    // The cause of each failure is logged for whoever investigates; here it is expected.
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('holds the order still from the press of Send until the office answers', async () => {
    const { screen, submitOrder, drafts, router } = await withOrder()
    const answer = pending<PastOrder>()
    submitOrder.mockReturnValue(answer.promise)
    screen.vm.press()
    await flushPromises()
    expect(state(screen)).toBe('sending')
    drafts.setQuantity('kitchen', 'milk', 9000)
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 2000 })
    screen.vm.press()
    answer.resolve(sentOrder({ locationId: 'kitchen' }))
    await flushPromises()
    expect(submitOrder).toHaveBeenCalledTimes(1)
    expect(state(screen)).toBe('idle')
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
    expect(router.currentRoute.value.params.reference).toBe('1051')
  })

  it('asks the office, and finishes the order when it arrived after all', async () => {
    const { screen, submitOrder, findSubmitted, drafts, router, submitKey } = await withOrder()
    submitOrder.mockRejectedValue(lost)
    const found = pending<PastOrder | null>()
    findSubmitted.mockReturnValue(found.promise)
    screen.vm.press()
    await flushPromises()
    expect(state(screen)).toBe('checking')
    expect(findSubmitted).toHaveBeenCalledWith(submitKey)
    found.resolve(sentOrder({ locationId: 'kitchen' }))
    await flushPromises()
    expect(drafts.draftFor('kitchen').quantities).toEqual({})
    expect(drafts.draftFor('kitchen').submitKey).not.toBe(submitKey)
    expect(router.currentRoute.value.name).toBe('order-sent')
    expect(submitOrder).toHaveBeenCalledTimes(1)
  })

  it('gives the order back, whole, when the office does not have it; sending again is the same order', async () => {
    const { screen, submitOrder, findSubmitted, drafts, submitKey } = await withOrder()
    submitOrder.mockRejectedValueOnce(lost)
    findSubmitted.mockResolvedValue(null)
    screen.vm.press()
    await flushPromises()
    expect(state(screen)).toBe('idle')
    expect(screen.vm.send.notSent.value).toBe(true)
    expect(drafts.draftFor('kitchen')).toMatchObject({ quantities: { milk: 2000 }, submitKey, sending: false })

    submitOrder.mockResolvedValue(sentOrder({ locationId: 'kitchen' }))
    screen.vm.press()
    await flushPromises()
    expect(submitOrder.mock.lastCall?.[0].submitKey).toBe(submitKey)
    // The office has it now: nothing says otherwise of the next order.
    expect(screen.vm.send.notSent.value).toBe(false)
  })

  it('keeps the order locked when the question itself fails, until the person asks again', async () => {
    const { screen, submitOrder, findSubmitted, drafts } = await withOrder()
    submitOrder.mockRejectedValue(lost)
    findSubmitted.mockRejectedValueOnce(lost)
    screen.vm.press()
    await flushPromises()
    expect(state(screen)).toBe('checkFailed')
    expect(drafts.draftFor('kitchen').sending).toBe(true)
    // It does not ask over and over by itself.
    await flushPromises()
    expect(findSubmitted).toHaveBeenCalledTimes(1)

    findSubmitted.mockResolvedValue(null)
    await screen.vm.send.check()
    expect(state(screen)).toBe('idle')
    expect(screen.vm.send.notSent.value).toBe(true)
  })

  it('waits for the connection, then asks by itself', async () => {
    const { screen, submitOrder, findSubmitted, online } = await withOrder()
    const answer = pending<PastOrder>()
    submitOrder.mockReturnValue(answer.promise)
    findSubmitted.mockResolvedValue(null)
    screen.vm.press()
    await flushPromises()
    online.value = false
    answer.reject(lost)
    await flushPromises()
    expect(state(screen)).toBe('waiting')
    expect(findSubmitted).not.toHaveBeenCalled()
    online.value = true
    await flushPromises()
    expect(findSubmitted).toHaveBeenCalledTimes(1)
    expect(state(screen)).toBe('idle')
  })

  it('asks again when the connection returns after a question that failed without it', async () => {
    const { screen, submitOrder, findSubmitted, online } = await withOrder()
    submitOrder.mockRejectedValue(lost)
    const question = pending<PastOrder | null>()
    findSubmitted.mockReturnValueOnce(question.promise)
    screen.vm.press()
    await flushPromises()
    online.value = false
    question.reject(lost)
    await flushPromises()
    expect(state(screen)).toBe('waiting')
    findSubmitted.mockResolvedValue(null)
    online.value = true
    await flushPromises()
    expect(findSubmitted).toHaveBeenCalledTimes(2)
    expect(state(screen)).toBe('idle')
  })

  it('settles a send left from before, when the app opens on it', async () => {
    const before = await withOrder()
    before.drafts.markSending('kitchen')
    before.screen.unmount()

    const after = await openApp()
    after.findSubmitted.mockResolvedValue(sentOrder({ locationId: 'kitchen' }))
    after.openScreen()
    await flushPromises()
    expect(after.findSubmitted).toHaveBeenCalledWith(before.submitKey)
    expect(after.drafts.draftFor('kitchen').quantities).toEqual({})
    expect(after.router.currentRoute.value.name).toBe('order-sent')
  })

  it('settles it at once on a screen that opens with everything already loaded', async () => {
    const { screen, openScreen, findSubmitted, drafts } = await withOrder()
    findSubmitted.mockResolvedValue(null)
    screen.unmount()
    drafts.markSending('kitchen')
    const next = openScreen()
    await flushPromises()
    expect(findSubmitted).toHaveBeenCalledTimes(1)
    expect(state(next)).toBe('idle')
  })

  it('carries a question asked on one screen over to the next, without asking twice', async () => {
    const { screen, openScreen, submitOrder, findSubmitted } = await withOrder()
    submitOrder.mockRejectedValue(lost)
    const question = pending<PastOrder | null>()
    findSubmitted.mockReturnValue(question.promise)
    screen.vm.press()
    await flushPromises()
    const next = openScreen()
    screen.unmount()
    await flushPromises()
    expect(state(next)).toBe('checking')
    expect(findSubmitted).toHaveBeenCalledTimes(1)
    question.resolve(null)
    await flushPromises()
    expect(state(next)).toBe('idle')
    expect(next.vm.send.notSent.value).toBe(true)
  })

  it('says "not sent" of the order it happened to only, and until it is closed', async () => {
    const { screen, submitOrder, findSubmitted } = await withOrder()
    submitOrder.mockRejectedValue(lost)
    findSubmitted.mockResolvedValue(null)
    screen.vm.press()
    await flushPromises()
    expect(screen.vm.send.notSent.value).toBe(true)
    screen.vm.order.setLocation('cafeteria')
    await flushPromises()
    expect(screen.vm.send.notSent.value).toBe(false)
    screen.vm.order.setLocation('kitchen')
    await flushPromises()
    expect(screen.vm.send.notSent.value).toBe(true)
    screen.vm.send.dismissNotSent()
    expect(screen.vm.send.notSent.value).toBe(false)
  })

  it('leaves the order alone when the send settles by itself while the question is out', async () => {
    const { screen, submitOrder, findSubmitted, drafts } = await withOrder()
    submitOrder.mockRejectedValue(lost)
    const question = pending<PastOrder | null>()
    findSubmitted.mockReturnValue(question.promise)
    screen.vm.press()
    await flushPromises()
    // Another tab learned that the office has it, and a new order was begun.
    drafts.clear('kitchen')
    drafts.setQuantity('kitchen', 'milk', 5000)
    question.resolve(null)
    await flushPromises()
    expect(drafts.draftFor('kitchen').quantities).toEqual({ milk: 5000 })
    expect(screen.vm.send.notSent.value).toBe(false)
  })
})
