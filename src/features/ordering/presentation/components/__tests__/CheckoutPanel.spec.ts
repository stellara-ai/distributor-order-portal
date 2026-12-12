// @vitest-environment happy-dom
import { enableAutoUnmount, mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import type { Cents } from '@core/money'
import { i18n } from '@/shared/i18n'
import CheckoutPanel from '../CheckoutPanel.vue'

enableAutoUnmount(afterEach)

const t = i18n.global.t as (key: string, values?: Record<string, unknown> | number) => string

const panel = (props: Record<string, unknown> = {}) =>
  mount(CheckoutPanel, {
    props: {
      location: 'Main kitchen',
      day: 'Monday, December 14',
      time: 'Evening',
      products: 3,
      total: 14400 as Cents,
      unpriced: 0,
      ready: true,
      label: t('order.send'),
      disabled: false,
      busy: false,
      offerAdd: false,
      clearable: true,
      ...props,
    },
    global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub, MoreMenu: true } },
  })

const sameDay = (canAdd: boolean) => ({ reference: '1050', count: 1, day: 'Mon Dec 14', canAdd, changing: false })
/** Each button's words: the async button keeps a hidden copy of its words so it never changes size, said once here. */
const buttons = (view: ReturnType<typeof panel>) =>
  view.findAll('button').map((button) => {
    const text = button.text()
    const half = text.slice(0, text.length / 2)
    return half + half === text ? half : text
  })

describe('CheckoutPanel', () => {
  it('says where, when and the total; no product list, one button to send', () => {
    const view = panel()
    expect(view.text()).toContain('Main kitchen')
    expect(view.text()).toContain('Monday, December 14')
    expect(view.text()).toContain('Evening')
    expect(view.text()).toContain('$144.00')
    expect(view.find('ul').exists()).toBe(false)
    expect(buttons(view)).toEqual([t('order.send')])
  })

  it('a day whose order can take these products: adding to it leads, sending one apart follows, each its own click', async () => {
    const view = panel({ sameDay: sameDay(true), offerAdd: true, label: t('order.sendSeparate') })
    expect(buttons(view)).toEqual([t('order.change.addTo', { reference: '1050' }), t('order.sendSeparate')])
    expect(view.text()).toContain(t('order.sameDay.choose', { reference: '1050' }))
    await view.findAll('button')[0]!.trigger('click')
    expect(view.emitted('add')).toHaveLength(1)
    expect(view.emitted('send')).toBeUndefined()
    await view.findAll('button')[1]!.trigger('click')
    expect(view.emitted('send')).toHaveLength(1)
  })

  it('a day whose order cannot take more: the warning, and only sending one apart', () => {
    const view = panel({ sameDay: sameDay(false), offerAdd: false, label: t('order.sendSeparate') })
    expect(view.text()).toContain(t('order.sameDay.another'))
    expect(buttons(view)).toEqual([t('order.sendSeparate')])
  })

  it('products the office has not priced are said, never counted as free', () => {
    const view = panel({ unpriced: 1 })
    expect(view.text()).toContain(t('order.summary.unpricedNote', 1))
  })
})
