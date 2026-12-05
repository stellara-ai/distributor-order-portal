// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'

import { i18n } from '@/shared/i18n'
import CancelOrderSheet from '../CancelOrderSheet.vue'

enableAutoUnmount(afterEach)

/** The confirm sheet as a plain box: its content and the confirm button. */
const ConfirmSheet = defineComponent({
  emits: ['confirm'],
  setup(_, { slots, emit, expose }) {
    expose({ open: () => {}, close: () => {} })
    return () => h('div', [slots.default?.(), h('button', { 'data-confirm': '', onClick: () => emit('confirm') }, 'Cancel order')])
  },
})

function sheet() {
  return mount(CancelOrderSheet, { props: { reference: '1093', busy: false }, global: { plugins: [i18n], stubs: { ConfirmSheet } } })
}
const chip = (wrapper: ReturnType<typeof sheet>, words: string) => wrapper.findAll('button').find((button) => button.text() === words)

describe('the business cancels an order', () => {
  it('cancels with no reason when none is chosen', async () => {
    const wrapper = sheet()
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([['']])
  })

  it('gives a usual reason in its words, and lets it go when tapped again', async () => {
    const wrapper = sheet()
    await chip(wrapper, 'Out of stock')?.trigger('click')
    await wrapper.find('[data-confirm]').trigger('click')
    await chip(wrapper, 'Out of stock')?.trigger('click')
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([['Out of stock'], ['']])
  })

  it('opens a field for Other only, and gives what is typed there, or none', async () => {
    const wrapper = sheet()
    expect(wrapper.find('input').exists()).toBe(false)
    await chip(wrapper, 'Other')?.trigger('click')
    await wrapper.find('[data-confirm]').trigger('click')
    await wrapper.find('input').setValue('  Truck broke down ')
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([[''], ['Truck broke down']])
  })
})
