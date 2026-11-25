// @vitest-environment happy-dom
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, shallowRef } from 'vue'

import { StaleOrderError } from '@core/chefChanges'

import type { OfficeSource } from '../../../data/source'
import { officeSourceKey } from '../../../data/source'
import type { OfficeOrder } from '../../../model'
import { useLineEditing } from '../useLineEditing'

enableAutoUnmount(afterEach)

const order = (reference: string, locationId: string) => ({ reference, locationId, revision: 3 }) as OfficeOrder
const edit = { target: { kind: 'product' as const, productId: 'milk' }, quantity: 2000 }

function open() {
  const getCatalog = vi.fn<OfficeSource['getCatalog']>().mockResolvedValue({ categories: [], products: [] })
  const editLine = vi.fn<OfficeSource['editLine']>()
  const addLine = vi.fn<OfficeSource['addLine']>()
  const current = shallowRef<OfficeOrder | undefined>(order('1042', 'kitchen'))
  const queryClient = new QueryClient({ defaultOptions: { queries: { networkMode: 'always', retry: false }, mutations: { networkMode: 'always' } } })
  const Screen = defineComponent({
    setup: () => ({ lines: useLineEditing(current) }),
    render: () => h('div'),
  })
  const wrapper = mount(Screen, {
    global: {
      plugins: [[VueQueryPlugin, { queryClient }]],
      provide: { [officeSourceKey as symbol]: { key: 'test', getCatalog, editLine, addLine } },
    },
  })
  return { current, getCatalog, editLine, addLine, lines: () => wrapper.vm.lines }
}

describe('changing the lines of the open order', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined))
  afterEach(() => vi.restoreAllMocks())

  it('reads the client’s catalog only once a product is asked for, and anew for the next order', async () => {
    const { current, getCatalog, lines } = open()
    await flushPromises()
    expect(getCatalog).not.toHaveBeenCalled()
    lines().wantCatalog()
    await flushPromises()
    expect(getCatalog).toHaveBeenCalledWith('kitchen')
    expect(lines().catalog).toEqual({ categories: [], products: [] })
    current.value = order('1050', 'cafeteria')
    await flushPromises()
    expect(getCatalog).toHaveBeenCalledTimes(1)
  })

  it('saves against the revision the line was opened at', async () => {
    const { editLine, addLine, lines } = open()
    editLine.mockResolvedValue(order('1042', 'kitchen'))
    addLine.mockResolvedValue(order('1042', 'kitchen'))
    expect(await lines().edit(2, edit)).toBe('saved')
    expect(editLine).toHaveBeenCalledWith('1042', 2, edit)
    const line = { product: { kind: 'catalog' as const, productId: 'milk' }, quantity: 1000 }
    expect(await lines().add(2, line)).toBe('saved')
    expect(addLine).toHaveBeenCalledWith('1042', 2, line)
  })

  it('tells a change refused because the order changed from one that failed', async () => {
    const { editLine, lines } = open()
    editLine.mockRejectedValueOnce(new StaleOrderError())
    expect(await lines().edit(2, edit)).toBe('stale')
    editLine.mockRejectedValueOnce(new Error('The connection dropped'))
    expect(await lines().edit(2, edit)).toBe('failed')
  })

  it('says a change is on its way until it is answered', async () => {
    const { editLine, lines } = open()
    let answer!: (saved: OfficeOrder) => void
    editLine.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const saving = lines().edit(2, edit)
    await flushPromises()
    expect(lines().saving).toBe(true)
    answer(order('1042', 'kitchen'))
    await saving
    await flushPromises()
    expect(lines().saving).toBe(false)
  })
})
