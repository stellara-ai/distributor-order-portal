import { describe, expect, it } from 'vitest'
import { ref } from 'vue'

import type { OfficeOrder } from '../../../model'
import { useHeldOrders } from '../useHeldOrders'

const order = (reference: string, status: OfficeOrder['status'] = 'sent') => ({ reference, status }) as OfficeOrder

describe('a list worked through on screen', () => {
  it('keeps an order that leaves it in its place, takes new ones in, and starts afresh with another view', async () => {
    const all = ref([order('a'), order('b'), order('c')])
    const view = ref('ready')
    const toInvoice = () => all.value.filter((item) => item.status === 'sent')
    const held = useHeldOrders(toInvoice, () => all.value, () => view.value)
    expect(held.value.map((item) => item.reference)).toEqual(['a', 'b', 'c'])

    all.value = [order('a'), order('b', 'confirmed'), order('c'), order('d')]
    await Promise.resolve()
    expect(held.value.map((item) => `${item.reference}:${item.status}`)).toEqual(['a:sent', 'b:confirmed', 'c:sent', 'd:sent'])

    view.value = 'review'
    await Promise.resolve()
    expect(held.value.map((item) => item.reference)).toEqual(['a', 'c', 'd'])
  })
})
