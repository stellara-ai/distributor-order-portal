// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import SignInForm from '../SignInForm.vue'

enableAutoUnmount(afterEach)

const props = { step: 'email' as const, sentTo: '', sentBy: 'text' as const, working: false, canResend: false }

function form(language: 'en' | 'es' = 'en', step: 'email' | 'code' = 'email') {
  i18n.global.locale.value = language
  return mount(SignInForm, { props: { ...props, step }, global: { plugins: [i18n] } })
}

describe('the sign-in form', () => {
  afterEach(() => (i18n.global.locale.value = 'en'))

  it("says under the field, in the page's language, that the email is missing, and sends nothing", async () => {
    const wrapper = form('es')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toBe('Escriba su correo.')
    expect(wrapper.find('input').attributes('aria-invalid')).toBe('true')
    expect(wrapper.emitted('email')).toBeUndefined()
  })

  it('says an email that is not complete, and the message goes once it is typed again', async () => {
    const wrapper = form()
    await wrapper.find('input').setValue('ana')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toBe('That email is not complete.')
    await wrapper.find('input').setValue('ana@example.com')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('email')).toEqual([['ana@example.com', 'text']])
  })

  it('says the code is missing', async () => {
    const wrapper = form('en', 'code')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role="alert"]').text()).toBe('Type the code.')
    expect(wrapper.emitted('code')).toBeUndefined()
  })

  it("never leaves it to the browser's bubble", () => {
    expect(form().find('form').attributes()).toHaveProperty('novalidate')
  })
})
