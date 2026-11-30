// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { OfficeOrder } from '../../../model'
import OrderActions from '../OrderActions.vue'

enableAutoUnmount(afterEach)

function order(products: [number | null, number][]): OfficeOrder {
  return {
    reference: '1046',
    invoiced: false,
    locationId: 'loc',
    placedBy: { name: 'Ana Ruiz', email: 'ana@example.com' },
    location: { id: 'loc', name: 'Kitchen', clientName: 'Client' },
    sentAt: '2026-11-20T13:00:00Z',
    deliveryDate: '2026-11-21',
    status: 'sent',
    revision: 1,
    note: '',
    requests: [],
    lines: products.map(([unitPrice, quantity], index) => ({ productId: `p${index}`, name: { en: 'Product', es: 'Producto' }, unit: { en: 'Each', es: 'Unidad' }, unitPrice, quantity })),
  }
}

const actions = (products: [number | null, number][], may = { invoice: true, edit: true }) =>
  mount(OrderActions, {
    props: { order: order(products), late: false, may, confirming: false, disabled: false, answering: false, answerFailed: false, undoing: false },
    global: { plugins: [i18n], stubs: { teleport: true } },
    attachTo: document.body,
  })
const button = (wrapper: ReturnType<typeof actions>, words: string) => wrapper.findAll('button').find((item) => item.text().includes(words))

describe('invoicing from the order', () => {
  it('invoices a priced order in one press', async () => {
    const wrapper = actions([[100, 1000]])
    await button(wrapper, 'Invoice')?.trigger('click')
    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  it('puts setting the price first when something has none, and never invoices it in one press', async () => {
    const wrapper = actions([[null, 2000], [100, 1000]])
    const texts = wrapper.findAll('button').map((item) => item.text())
    expect(texts.some((text) => text.includes('Set price'))).toBe(true)
    const asIs = button(wrapper, 'Invoice, no price')
    expect(asIs).toBeDefined()
    await asIs?.trigger('click')
    expect(wrapper.emitted('confirm')).toBeUndefined()
  })

  it('has no Invoice for someone who may not invoice', () => {
    const wrapper = actions([[500, 1000]], { invoice: false, edit: true })
    expect(button(wrapper, 'Invoice')).toBeUndefined()
  })
})
