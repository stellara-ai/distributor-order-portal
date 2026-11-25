// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import QuantityControl from '../QuantityControl.vue'

enableAutoUnmount(afterEach)

function control(props: { quantity: number; locked?: boolean }) {
  return mount(QuantityControl, { props: { label: 'Whole milk', ...props }, global: { plugins: [i18n] } })
}

describe('the quantity of a line', () => {
  it('goes up and down by one, never below zero', async () => {
    const wrapper = control({ quantity: 2000 })
    const [less, , more] = wrapper.findAll('button')
    await less?.trigger('click')
    await more?.trigger('click')
    expect(wrapper.emitted('change')).toEqual([[1000], [3000]])
    expect(control({ quantity: 0 }).findAll('button')[0]?.attributes('disabled')).toBeDefined()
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
})
