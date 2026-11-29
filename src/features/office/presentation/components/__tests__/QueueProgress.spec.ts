// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import QueueProgress from '../QueueProgress.vue'

enableAutoUnmount(afterEach)

const bar = (props: { invoiced: number; waiting: number; position?: number; at?: number }) => mount(QueueProgress, { props, global: { plugins: [i18n] } })
const fill = (wrapper: ReturnType<typeof bar>) => wrapper.find('[role="progressbar"] .bg-ok').attributes('style')
const dot = (wrapper: ReturnType<typeof bar>) => wrapper.find('[data-dot]').attributes('style')

describe('the queue’s progress', () => {
  it('says where the one on screen stands among those waiting, and how many are invoiced', () => {
    const text = bar({ invoiced: 3, waiting: 5, position: 2 }).text()
    expect(text).toContain('2 of 5 to invoice')
    expect(text).toContain('3 invoiced')
  })

  it('fills with the day’s invoicing only, wherever the one on screen is', () => {
    expect(fill(bar({ invoiced: 2, waiting: 6, position: 1 }))).toContain('width: 25%')
    expect(fill(bar({ invoiced: 2, waiting: 6, position: 5 }))).toContain('width: 25%')
  })

  it('puts the dot on the order on screen, from where the green ends to the end of the bar', () => {
    // 2 invoiced of 8 fill 25%; the 6 waiting spread from there to the end.
    expect(dot(bar({ invoiced: 2, waiting: 6, position: 1 }))).toContain('translateX(25%)')
    expect(dot(bar({ invoiced: 2, waiting: 6, position: 3 }))).toContain('translateX(55%)')
    expect(dot(bar({ invoiced: 2, waiting: 6, position: 6 }))).toContain('translateX(100%)')
    expect(dot(bar({ invoiced: 7, waiting: 1, position: 1 }))).toContain('translateX(100%)')
  })

  it('moves the dot with a swipe, between two orders while it turns', () => {
    expect(dot(bar({ invoiced: 2, waiting: 6, position: 3, at: 2.5 }))).toContain('translateX(62.5%)')
  })

  it('reads the same with hundreds of orders', () => {
    const wrapper = bar({ invoiced: 100, waiting: 300, position: 1 })
    expect(wrapper.findAll('[role="progressbar"] span')).toHaveLength(1)
    expect(fill(wrapper)).toContain('width: 25%')
  })

  it('tells a screen reader the same words, and the day’s numbers', () => {
    const progress = bar({ invoiced: 3, waiting: 5, position: 2 }).find('[role="progressbar"]')
    expect(progress.attributes('aria-label')).toBe('2 of 5 to invoice')
    expect([progress.attributes('aria-valuenow'), progress.attributes('aria-valuemax')]).toEqual(['3', '8'])
  })

  it('says how many were invoiced once nothing waits, on a full bar with no dot', () => {
    const wrapper = bar({ invoiced: 8, waiting: 0 })
    expect(wrapper.text()).toContain('8 of 8 invoiced')
    expect(fill(wrapper)).toContain('width: 100%')
    expect(wrapper.find('[data-dot]').exists()).toBe(false)
  })
})
