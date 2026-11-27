// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AsyncButton from '../AsyncButton.vue'

const visible = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('.grid > span').filter((span) => !span.classes('invisible')).map((span) => span.text())

describe('a button for an action that takes a moment', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('is off at once when pressed, and says it is busy after a quarter second', async () => {
    const wrapper = mount(AsyncButton, { props: { busy: false, label: 'Send order', busyLabel: 'Sending…' } })
    await wrapper.setProps({ busy: true })
    expect(wrapper.attributes('disabled')).toBeDefined()
    expect(wrapper.attributes('aria-busy')).toBe('true')
    expect(visible(wrapper)).toEqual(['Send order'])
    vi.advanceTimersByTime(250)
    await wrapper.vm.$nextTick()
    expect(visible(wrapper)).toEqual(['Sending…'])
  })

  it('keeps every label in one cell, so its width never changes', () => {
    const wrapper = mount(AsyncButton, { props: { busy: false, label: 'Save', busyLabel: 'Saving…', doneLabel: 'Saved' } })
    expect(wrapper.findAll('.grid > span')).toHaveLength(3)
    expect(wrapper.findAll('.grid > span').every((span) => span.classes('col-start-1') && span.classes('row-start-1'))).toBe(true)
  })

  it('shows a check with its words when done', () => {
    const wrapper = mount(AsyncButton, { props: { busy: false, label: 'Save', doneLabel: 'Saved', done: true } })
    expect(visible(wrapper)).toEqual(['Saved'])
  })

  it('reads its name aloud when it shows an icon alone', () => {
    const wrapper = mount(AsyncButton, { props: { busy: false, label: 'Print', iconOnly: true }, slots: { default: '<svg />' } })
    expect(wrapper.attributes('aria-label')).toBe('Print')
  })
})
