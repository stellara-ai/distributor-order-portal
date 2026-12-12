// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '@/shared/i18n'
import QuantityControl from '../QuantityControl.vue'

/** Whether the device has a mouse: with one the number is a text field, on touch a button opening the pad. */
const pointer = vi.hoisted(() => ({ fine: false }))
vi.mock('@/shared/pointer', () => ({
  get typesIn() {
    return pointer.fine
  },
}))

enableAutoUnmount(afterEach)

function control(props: { quantity: number; locked?: boolean; editing?: boolean }) {
  return mount(QuantityControl, { props: { label: 'Whole milk', ...props }, global: { plugins: [i18n] }, attachTo: document.body })
}

describe('the quantity of a line', () => {
  afterEach(() => {
    pointer.fine = false
  })

  it('goes up and down by one, never below zero', async () => {
    const wrapper = control({ quantity: 2000 })
    await wrapper.get('[aria-label="One less: Whole milk"]').trigger('click')
    await wrapper.get('[aria-label="One more: Whole milk"]').trigger('click')
    expect(wrapper.emitted('change')).toEqual([[1000], [3000]])
    expect(control({ quantity: 0 }).get('[aria-label="One less: Whole milk"]').attributes('disabled')).toBeDefined()
  })

  it('holds still while the order is locked', async () => {
    const wrapper = control({ quantity: 2000, locked: true })
    for (const button of wrapper.findAll('button')) {
      expect(button.attributes('disabled')).toBeDefined()
      await button.trigger('click')
    }
    expect(wrapper.emitted('change')).toBeUndefined()
    expect(wrapper.emitted('type')).toBeUndefined()
  })

  it('on a touch screen, pressing the number opens the pad', async () => {
    const wrapper = control({ quantity: 2000 })
    expect(wrapper.find('input').exists()).toBe(false)
    await wrapper.findAll('button')[1]?.trigger('click')
    expect(wrapper.emitted('type')).toHaveLength(1)
  })

  it('with a mouse, the number is a field: typed in, each change counts, the digits only, kept as typed', async () => {
    pointer.fine = true
    const wrapper = control({ quantity: 1_250_000 })
    const field = wrapper.get('input')
    expect(field.element.value).toBe('1,250')
    await field.trigger('focus')
    expect(wrapper.emitted('type')).toHaveLength(1)
    expect(field.classes()).toContain('ring-2')
    await field.setValue('1,212')
    expect(wrapper.emitted('change')?.at(-1)).toEqual([1_212_000])
    expect(field.element.value).toBe('1,212')
    await field.setValue('')
    expect(wrapper.emitted('change')?.at(-1)).toEqual([0])
  })

  it('with a mouse, leaving the field ends typing and shows the quantity again', async () => {
    pointer.fine = true
    const wrapper = control({ quantity: 3000 })
    const field = wrapper.get('input')
    await field.trigger('focus')
    await wrapper.setProps({ editing: true })
    await field.trigger('blur')
    expect(wrapper.emitted('type')).toHaveLength(2)
    expect(field.classes()).not.toContain('ring-2')
    expect(field.element.value).toBe('3')
  })
})
