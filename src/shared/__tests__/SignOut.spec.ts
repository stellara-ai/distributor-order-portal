// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { i18n } from '../i18n'
import SignOut from '../SignOut.vue'

function show(unsent: number) {
  const signOut = vi.fn(async () => undefined)
  const wrapper = mount(SignOut, { props: { account: { email: ref('ana@example.com'), unsent: ref(unsent), signOut } }, global: { plugins: [i18n] } })
  const press = (text: string) => wrapper.findAll('button').find((button) => button.text() === text)!.trigger('click')
  return { wrapper, signOut, press }
}

describe('the way out', () => {
  it('leaves at once with nothing unsent', async () => {
    const { signOut, press } = show(0)
    await press('Sign out')
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('warns before erasing orders, and can stay', async () => {
    const { wrapper, signOut, press } = show(2)
    await press('Sign out')
    expect(signOut).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('2 unsent orders will be erased.')
    await press('Stay')
    expect(wrapper.text()).not.toContain('erased')
    await press('Sign out')
    await press('Erase and sign out')
    expect(signOut).toHaveBeenCalledTimes(1)
  })
})
