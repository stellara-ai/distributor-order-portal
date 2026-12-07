// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import ReasonsEditor from '../ReasonsEditor.vue'

enableAutoUnmount(afterEach)

const editor = (reasons = [{ name: 'Left with security', needsLook: false }]) => mount(ReasonsEditor, { props: { reasons, label: 'Reasons', kinds: true, empty: 'None' }, global: { plugins: [i18n] } })
/** The two choices of the reason being added: the last pair on the page. */
const newKind = (wrapper: ReturnType<typeof editor>) => wrapper.findAll('[role="radiogroup"]').at(-1)

describe('the business’s own reasons', () => {
  it('shows what each one means', () => {
    const chosen = editor([{ name: 'Box dented', needsLook: true }]).find('[role="radio"][aria-checked="true"]')
    expect(chosen.text()).toBe('Needs a look')
  })

  it('adds a new one only once it is said to be All good or Needs a look', async () => {
    const wrapper = editor()
    expect(newKind(wrapper)?.find('[aria-checked="true"]').exists()).toBe(false)
    await wrapper.find('input').setValue('Box dented')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(wrapper.text()).toContain('Choose All good or Needs a look.')

    await newKind(wrapper)?.findAll('[role="radio"]')[1]?.trigger('click')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('save')).toEqual([[[{ name: 'Left with security', needsLook: false }, { name: 'Box dented', needsLook: true }]]])
  })

  it('changes what one means in place', async () => {
    const wrapper = editor()
    await wrapper.findAll('[role="radiogroup"]')[0]?.findAll('[role="radio"]')[1]?.trigger('click')
    expect(wrapper.emitted('save')).toEqual([[[{ name: 'Left with security', needsLook: true }]]])
  })
})
