// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'

import { i18n } from '@/shared/i18n'
import CorrectInvoiceSheet from '../CorrectInvoiceSheet.vue'

enableAutoUnmount(afterEach)

/** The confirm sheet as a plain box: its content, its error and the confirm button. */
const ConfirmSheet = defineComponent({
  props: { error: { type: String, default: undefined } },
  emits: ['confirm'],
  setup(props, { slots, emit, expose }) {
    expose({ open: () => {}, close: () => {} })
    return () => h('div', [slots.default?.(), h('p', { 'data-error': '' }, props.error ?? ''), h('button', { 'data-confirm': '', onClick: () => emit('confirm') }, 'Void invoice')])
  },
})

const reasons = { cancel: [], correction: ['Wrong price', 'Wrong quantity'], cancelOtherWords: false, correctionOtherWords: true }

function sheet(correctionOtherWords = true) {
  return mount(CorrectInvoiceSheet, { props: { number: '82', method: 'void_and_replace', busy: false, reasons: { ...reasons, correctionOtherWords } }, global: { plugins: [i18n], stubs: { ConfirmSheet, ToggleSwitch: true } } })
}
const chip = (wrapper: ReturnType<typeof sheet>, words: string) => wrapper.findAll('button').find((button) => button.text() === words)
const confirm = (wrapper: ReturnType<typeof sheet>) => wrapper.find('[data-confirm]').trigger('click')

describe('voiding an invoice', () => {
  it('needs a reason', async () => {
    const wrapper = sheet()
    await confirm(wrapper)
    expect(wrapper.emitted('correct')).toBeUndefined()
    expect(wrapper.find('[data-error]').text()).not.toBe('')
  })

  it('gives one of the business’s reasons, and lets it go when tapped again', async () => {
    const wrapper = sheet()
    await chip(wrapper, 'Wrong price')?.trigger('click')
    await confirm(wrapper)
    await chip(wrapper, 'Wrong price')?.trigger('click')
    await confirm(wrapper)
    expect(wrapper.emitted('correct')).toEqual([[{ reason: 'Wrong price', other: false }, 'void_and_replace', false]])
  })

  it('opens a field for Other only, and gives what is typed there', async () => {
    const wrapper = sheet()
    expect(wrapper.find('input').exists()).toBe(false)
    await chip(wrapper, 'Other')?.trigger('click')
    await confirm(wrapper)
    expect(wrapper.emitted('correct')).toBeUndefined()
    await wrapper.find('input').setValue('  Billed to the wrong location ')
    await confirm(wrapper)
    expect(wrapper.emitted('correct')).toEqual([[{ reason: 'Billed to the wrong location', other: true }, 'void_and_replace', false]])
  })

  it('takes Other alone when the business lets it', async () => {
    const wrapper = sheet(false)
    await chip(wrapper, 'Other')?.trigger('click')
    await confirm(wrapper)
    expect(wrapper.emitted('correct')).toEqual([[{ reason: '', other: true }, 'void_and_replace', false]])
  })
})
