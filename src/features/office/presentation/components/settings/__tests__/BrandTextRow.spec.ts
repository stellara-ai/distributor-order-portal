// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import BrandTextRow from '../BrandTextRow.vue'

enableAutoUnmount(afterEach)

const row = (fill: string, value: unknown) => mount(BrandTextRow, { props: { label: 'Text on main color', fill, value, saved: false }, global: { plugins: [i18n] } })

describe('the text on a business’s color', () => {
  it('offers Auto, White and Black, with Auto chosen until the business picks', async () => {
    const wrapper = row('#58cc02', undefined)
    const buttons = wrapper.findAll('button')
    expect(buttons.map((button) => button.text())).toHaveLength(3)
    expect(buttons[0]?.attributes('aria-checked')).toBe('true')
    await buttons[1]?.trigger('click')
    expect(wrapper.emitted('choose')).toEqual([['white']])
  })

  it('says when the choice is hard to read, and not otherwise', () => {
    expect(row('#ffd814', 'white').find('[role="status"]').exists()).toBe(true)
    expect(row('#0071e3', 'white').find('[role="status"]').exists()).toBe(false)
    expect(row('#ffd814', 'auto').find('[role="status"]').exists()).toBe(false)
  })
})
