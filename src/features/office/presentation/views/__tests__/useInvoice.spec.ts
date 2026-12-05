// @vitest-environment happy-dom
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, shallowRef } from 'vue'

import type { OfficeSource } from '../../../data/source'
import { officeSourceKey } from '../../../data/source'
import type { OfficeOrder } from '../../../model'
import { useInvoice } from '../useInvoice'

enableAutoUnmount(afterEach)

const now = '2026-11-25T15:00:00.000Z'
const line = (unitPrice: number | null) => ({ productId: 'milk', quantity: 1000, unitPrice })

function order(more: Partial<Record<keyof OfficeOrder, unknown>> = {}): OfficeOrder {
  return { reference: '1042', revision: 1, status: 'confirmed', confirmedAt: '2026-11-25T14:00:00.000Z', lines: [line(250)], requests: [], invoiced: true, ...more } as OfficeOrder
}

function open(first: OfficeOrder | undefined) {
  const getInvoice = vi.fn<OfficeSource['getInvoice']>().mockImplementation(async (reference) => ({ number: `5${reference}`, pdf: new Blob([reference]) }))
  const current = shallowRef(first)
  const queryClient = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false } } })
  const Screen = defineComponent({
    setup: () => ({ invoice: useInvoice(current) }),
    render: () => h('div'),
  })
  const wrapper = mount(Screen, {
    global: { plugins: [[VueQueryPlugin, { queryClient }]], provide: { [officeSourceKey as symbol]: { key: 'test', getInvoice, invoiceLink: async (path: string) => `https://files/${path}` } } },
  })
  return { current, getInvoice, wrapper, state: () => wrapper.vm.invoice.state.value, retry: () => wrapper.vm.invoice.retry() }
}

describe('the open order’s invoice', () => {
  let made = 0
  const revoke = vi.fn<(url: string) => void>()

  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse(now), toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    made = 0
    revoke.mockReset()
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++made}`)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoke)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const settle = async () => {
    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
  }

  it('is ready to view once read', async () => {
    const { state } = open(order())
    expect(state()).toEqual({ kind: 'loading' })
    await settle()
    expect(state()).toEqual({ kind: 'ready', number: '51042', url: 'blob:1', open: 'blob:1' })
  })

  it('is opened under the name it is kept by', async () => {
    const opened = open(undefined)
    opened.getInvoice.mockResolvedValueOnce({ number: '5', pdf: new Blob(['5']), path: 'b/l/i/2026-11-26_5_Kitchen.pdf' })
    opened.current.value = order()
    await settle()
    await settle()
    expect(opened.state()).toMatchObject({ url: 'blob:1', open: 'https://files/b/l/i/2026-11-26_5_Kitchen.pdf' })
  })

  it.each([
    ['new', { status: 'sent' }],
    ['canceled', { status: 'canceled' }],
    ['waiting for a price', { lines: [line(250), line(null)] }],
  ])('is not there for an order that is %s', async (_, more) => {
    const { state, getInvoice } = open(order(more))
    await settle()
    expect(state()).toBeUndefined()
    expect(getInvoice).not.toHaveBeenCalled()
  })

  it('is said to be made while one just invoiced is read, and to be read when it was made already', async () => {
    expect(open(order({ invoiced: false })).state()).toEqual({ kind: 'making' })
    expect(open(order()).state()).toEqual({ kind: 'loading' })
  })

  it('appears by itself when the time to undo passes', async () => {
    const { state, getInvoice } = open(order({ confirmedAt: now, invoiced: false }))
    await settle()
    expect([state(), getInvoice.mock.calls.length]).toEqual([undefined, 0])
    await vi.advanceTimersByTimeAsync(120_000)
    await settle()
    expect(state()).toMatchObject({ kind: 'ready' })
  })

  it('is read again when the order changes, and lets the earlier PDF go', async () => {
    const { current, state, getInvoice } = open(order())
    await settle()
    current.value = order({ revision: 2 })
    await nextTick()
    expect(state()).toEqual({ kind: 'loading' })
    await settle()
    expect(getInvoice).toHaveBeenCalledTimes(2)
    expect(revoke).toHaveBeenCalledWith('blob:1')
  })

  it('never shows one order’s invoice on another', async () => {
    const { current, state } = open(order())
    await settle()
    current.value = order({ reference: '1050', status: 'sent' })
    await nextTick()
    expect(state()).toBeUndefined()
    current.value = order({ reference: '1043' })
    await nextTick()
    expect(state()).toEqual({ kind: 'loading' })
    await settle()
    expect(state()).toMatchObject({ number: '51043' })
  })

  it('says when it could not be read, and reads it when asked again', async () => {
    const opened = open(undefined)
    opened.getInvoice.mockRejectedValueOnce(new Error('offline'))
    opened.current.value = order()
    await settle()
    expect(opened.state()).toEqual({ kind: 'failed' })
    opened.retry()
    await settle()
    expect(opened.state()).toMatchObject({ kind: 'ready' })
  })

  it('lets the PDF go when the screen closes', async () => {
    const { wrapper } = open(order())
    await settle()
    wrapper.unmount()
    expect(revoke).toHaveBeenCalledWith('blob:1')
  })
})
