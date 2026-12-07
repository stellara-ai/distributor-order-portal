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

const reasons = { cancel: ['Out of stock', 'Customer called'], correction: [], cancelOtherWords: false, correctionOtherWords: true }

function sheet(cancelOtherWords = false) {
  return mount(CancelOrderSheet, { props: { reference: '1093', busy: false, reasons: { ...reasons, cancelOtherWords } }, global: { plugins: [i18n], stubs: { ConfirmSheet } } })
}
const none = { reason: '', other: false }
const chip = (wrapper: ReturnType<typeof sheet>, words: string) => wrapper.findAll('button').find((button) => button.text() === words)

describe('the business cancels an order', () => {
  it('cancels with no reason when none is chosen', async () => {
    const wrapper = sheet()
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([[none]])
  })

  it('gives one of the business’s reasons, and lets it go when tapped again', async () => {
    const wrapper = sheet()
    await chip(wrapper, 'Out of stock')?.trigger('click')
    await wrapper.find('[data-confirm]').trigger('click')
    await chip(wrapper, 'Out of stock')?.trigger('click')
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([[{ reason: 'Out of stock', other: false }], [none]])
  })

  it('opens a field for Other only, and gives what is typed there, or none', async () => {
    const wrapper = sheet()
    expect(wrapper.find('input').exists()).toBe(false)
    await chip(wrapper, 'Other')?.trigger('click')
    await wrapper.find('[data-confirm]').trigger('click')
    await wrapper.find('input').setValue('  Truck broke down ')
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([[{ reason: '', other: true }], [{ reason: 'Truck broke down', other: true }]])
  })

  it('asks Other to say why when the business wants it', async () => {
    const wrapper = sheet(true)
    await chip(wrapper, 'Other')?.trigger('click')
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toBeUndefined()
    await wrapper.find('input').setValue('Truck broke down')
    await wrapper.find('[data-confirm]').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([[{ reason: 'Truck broke down', other: true }]])
  })
})
