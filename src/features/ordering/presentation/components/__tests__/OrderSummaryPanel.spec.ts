// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { OrderInHand, Product } from '../../../model'
import OrderSummaryPanel from '../OrderSummaryPanel.vue'

enableAutoUnmount(afterEach)

const milk: Product = { id: 'milk', categoryId: 'dairy', name: { en: 'Whole milk', es: 'Leche entera' }, unit: { en: 'Gallon', es: 'Galón' }, unitPrice: 419 }

function panel(removable: string[], more: Partial<OrderInHand> = {}) {
  const order: OrderInHand = {
    ...more,
    ready: true,
    empty: false,
    clearable: true,
    lines: [{ product: milk, quantity: 52000 }],
    requests: [],
    summary: { productCount: 1, total: 21788, unpricedCount: 0 },
    removable,
  }
  return mount(OrderSummaryPanel, { props: { order, actionLabel: 'Review' }, global: { plugins: [i18n] } })
}

const pad = (wrapper: ReturnType<typeof panel>) => wrapper.find('[role="group"]')
const key = (wrapper: ReturnType<typeof panel>, label: string) => pad(wrapper).findAll('button').find((button) => button.text() === label || button.attributes('aria-label') === label)!

describe("the order beside the list, on a desktop", () => {
  it('is titled with the favorite it was filled from, and says how it goes', () => {
    const wrapper = panel(['milk'], { fromFavorite: 'Weekday order', fromSchedule: { kind: 'auto', next: 'Tue, Dec 15 · 9:00 AM', repeat: 'Every Mon–Fri' } })
    expect(wrapper.get('h2').text()).toBe('Weekday order')
    expect(wrapper.get('[data-mark]').attributes('data-mark')).toBe('auto')
    expect(wrapper.text()).toContain('Tue, Dec 15 · 9:00 AM')
    expect(wrapper.text()).toContain('Every Mon–Fri')
  })

  it('keeps Clear order under its ⋯, not in its foot', async () => {
    const wrapper = panel(['milk'])
    expect(wrapper.findAll('button:not([role="menuitem"])').some((button) => button.text() === i18n.global.t('order.clear.action'))).toBe(false)
    await wrapper.get('button[aria-haspopup="menu"]').trigger('click')
    const clear = wrapper.findAll('[role="menuitem"]').find((item) => item.text() === i18n.global.t('order.clear.action'))!
    await clear.trigger('click')
    expect(wrapper.emitted('clear')).toHaveLength(1)
  })

  it('keeps "Your order" while a sent order is being changed', () => {
    const heading = panel(['milk'], { fromFavorite: 'Weekday order', changing: 'A-12' }).get('h2')
    expect(heading.text()).not.toContain('Weekday order')
  })

  it('changes a line by typing its quantity', async () => {
    const wrapper = panel(['milk'])
    await wrapper.find('li button[aria-expanded]').trigger('click')
    await key(wrapper, '4').trigger('click')
    await key(wrapper, '0').trigger('click')
    await key(wrapper, i18n.global.t('order.pad.done')).trigger('click')
    expect(wrapper.emitted('quantity')).toEqual([['milk', 4000], ['milk', 40000]])
    expect(wrapper.emitted('remove')).toBeUndefined()
    expect(pad(wrapper).exists()).toBe(false)
  })

  it('takes the line out when typed down to 0 and kept, and not before', async () => {
    const wrapper = panel(['milk'])
    await wrapper.find('li button[aria-expanded]').trigger('click')
    await key(wrapper, i18n.global.t('order.pad.delete')).trigger('click')
    expect(wrapper.emitted('quantity')).toBeUndefined()
    expect(wrapper.emitted('remove')).toBeUndefined()
    await key(wrapper, i18n.global.t('order.pad.done')).trigger('click')
    expect(wrapper.emitted('remove')).toEqual([['milk']])
  })

  it('cannot be typed while the line cannot change', () => {
    expect(panel([]).find('li button[aria-expanded]').exists()).toBe(false)
  })
})
