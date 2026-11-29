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

const actions = (products: [number | null, number][]) =>
  mount(OrderActions, {
    props: { order: order(products), late: false, confirming: false, disabled: false, answering: false, answerFailed: false, undoing: false },
    global: { plugins: [i18n], stubs: { teleport: true } },
    attachTo: document.body,
  })
const button = (wrapper: ReturnType<typeof actions>, words: string) => wrapper.findAll('button').find((item) => item.text().includes(words) && item.element.closest('[inert]') === null)
/** What the main button says: its other words are there, faded out, for the next order. */
const main = (wrapper: ReturnType<typeof actions>) => wrapper.find('[data-main] [aria-hidden="false"]').text()

describe('invoicing from the order', () => {
  it('invoices a priced order in one press', async () => {
    const wrapper = actions([[100, 1000]])
    expect(main(wrapper)).toBe('Invoice')
    // Invoicing without a price stays folded away, out of reach.
    expect(wrapper.find('[inert]').text()).toContain('Invoice without price')
    await wrapper.find('[data-main]').trigger('click')
    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  it('puts setting the price first when something has none, and never invoices it in one press', async () => {
    const wrapper = actions([[null, 2000], [100, 1000]])
    expect(main(wrapper)).toBe('Set price')
    await wrapper.find('[data-main]').trigger('click')
    await button(wrapper, 'Invoice without price')?.trigger('click')
    expect(wrapper.emitted('confirm')).toBeUndefined()
  })
})
