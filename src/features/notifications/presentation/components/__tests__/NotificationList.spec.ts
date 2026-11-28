// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { AppNotification } from '../../../model'
import NotificationList from '../NotificationList.vue'

enableAutoUnmount(afterEach)

const notification = (overrides: Partial<AppNotification> = {}): AppNotification => ({
  id: '1',
  title: 'New order 1035',
  body: 'Main Kitchen sent order 1035 for Sat, Nov 28.',
  to: '/office/orders/1035',
  createdAt: '2026-11-28T14:05:00Z',
  read: false,
  ...overrides,
})
const list = (notifications: AppNotification[]) => mount(NotificationList, { props: { notifications }, global: { plugins: [i18n] } })

describe('the notification list', () => {
  it('says what will come here when there is nothing', () => {
    const text = list([]).text()
    expect(text).toContain('Nothing yet')
    expect(text).toContain('Order updates show up here.')
  })

  it('marks the unread ones for the eye and for screen readers', () => {
    const wrapper = list([notification(), notification({ id: '2', read: true, title: 'Order 1034 signed' })])
    const rows = wrapper.findAll('li')
    expect(rows[0]?.text()).toContain('Unread:')
    expect(rows[0]?.find('.font-semibold').exists()).toBe(true)
    expect(rows[1]?.text()).not.toContain('Unread:')
  })

  it('opens one that leads somewhere, and only that kind is a button', async () => {
    const wrapper = list([notification(), notification({ id: '2', to: undefined })])
    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(1)
    await buttons[0]?.trigger('click')
    expect(wrapper.emitted('open')?.[0]).toEqual([notification()])
  })

  it('keeps a very long unbroken name inside its row', () => {
    const wrapper = list([notification({ title: `Pedido 1035 ${'Restaurante'.repeat(20)}` })])
    expect(wrapper.find('li span span').classes()).toContain('[overflow-wrap:anywhere]')
  })
})
