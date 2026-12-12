// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'

import { i18n } from '@/shared/i18n'
import UpdateFavoriteSheet from '../UpdateFavoriteSheet.vue'

enableAutoUnmount(afterEach)

/** The confirm sheet as a plain box: its words, its content and the confirm button. */
const ConfirmSheet = defineComponent({
  props: { title: String, about: String, body: String, actionLabel: String, safeLabel: String },
  emits: ['confirm'],
  setup(props, { slots, emit, expose }) {
    expose({ open: () => {}, close: () => {} })
    return () =>
      h('div', [
        h('h2', props.title),
        h('p', props.about),
        h('p', props.body),
        slots.default?.(),
        h('button', { 'data-confirm': '', onClick: () => emit('confirm') }, props.actionLabel),
        h('button', { 'data-safe': '' }, props.safeLabel),
      ])
  },
})

const sheet = (props: Record<string, unknown>) =>
  mount(UpdateFavoriteSheet, { props: { name: 'Dairy, every weekday', added: 0, removed: 0, changed: 0, saving: false, failed: false, ...props }, global: { plugins: [i18n], stubs: { ConfirmSheet } } })

describe('asked before a favorite takes the order in hand', () => {
  it('for one that sends on its own, says so, when next, and how many products it gains', async () => {
    const wrapper = sheet({ kind: 'auto', next: 'Tue, Dec 15 · 9:00 AM', added: 6 })
    expect(wrapper.get('h2').text()).toBe('Change an order that sends on its own?')
    expect(wrapper.text()).toContain('Dairy, every weekday')
    expect(wrapper.text()).toContain('next on Tue, Dec 15 · 9:00 AM')
    expect(wrapper.text()).toContain('6 products added')
    expect(wrapper.get('[data-confirm]').text()).toBe('Yes, add 6 products')
    expect(wrapper.get('[data-safe]').text()).toBe('Keep it as it was')
    await wrapper.get('[data-confirm]').trigger('click')
    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  it('for a scheduled one, and a plain favorite, says which it is', () => {
    expect(sheet({ kind: 'scheduled', added: 1 }).get('h2').text()).toBe('Change a scheduled order?')
    expect(sheet({ added: 1 }).get('h2').text()).toBe('Update this favorite?')
  })

  it('counts every kind of change, and saves the changes when it is more than products added', () => {
    const wrapper = sheet({ added: 1, removed: 2, changed: 3 })
    expect(wrapper.text()).toContain('1 product added')
    expect(wrapper.text()).toContain('2 products taken out')
    expect(wrapper.text()).toContain('3 quantities changed')
    expect(wrapper.get('[data-confirm]').text()).toBe('Yes, save the changes')
  })
})
