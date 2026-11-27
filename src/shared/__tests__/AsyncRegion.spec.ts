// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AsyncRegion from '../AsyncRegion.vue'
import { i18n } from '../i18n'
import type { Region } from '../region'

function show(region: Region) {
  return mount(AsyncRegion, { props: { region }, slots: { default: '<p>The orders</p>' }, global: { plugins: [i18n] } })
}

describe('an area of a screen in its five states', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows shapes only once loading lasts a quarter second', async () => {
    const wrapper = show({ state: 'loading', refreshing: false })
    expect(wrapper.find('[aria-hidden="true"]').exists()).toBe(false)
    vi.advanceTimersByTime(250)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[aria-hidden="true"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('The orders')
  })

  it('says it did not load, with Try again, only when there is nothing to show', async () => {
    const wrapper = show({ state: 'error', refreshing: false })
    expect(wrapper.find('[role="alert"]').text()).toContain('This didn’t load.')
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('keeps the data when a refresh fails, under a strip that says so', () => {
    const wrapper = show({ state: 'stale', refreshing: false })
    expect(wrapper.text()).toContain('The orders')
    expect(wrapper.text()).toContain('Couldn’t refresh. Showing what was saved.')
  })

  it('says it is updating only when a refresh takes over a second', async () => {
    const wrapper = show({ state: 'loaded', refreshing: true })
    vi.advanceTimersByTime(900)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('Updating')
    vi.advanceTimersByTime(100)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Updating…')
    expect(wrapper.text()).toContain('The orders')
  })
})
