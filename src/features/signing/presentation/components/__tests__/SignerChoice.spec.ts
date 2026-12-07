// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import SignerChoice from '../SignerChoice.vue'

enableAutoUnmount(afterEach)

const signers = [
  { id: 'c1', name: 'Grace Kim' },
  { id: 'c2', name: 'Luis Ortega' },
]

function handedOver({ contactId, typing = false, name = '', email = '', listed = signers }: { contactId?: string; typing?: boolean; name?: string; email?: string; listed?: typeof signers } = {}) {
  return mount(SignerChoice, { props: { self: undefined, signers: listed, contactId, typing, name, email }, global: { plugins: [i18n] } })
}

describe('who signs on the business’s phone', () => {
  it('is picked from a list: nobody at first, the location’s signers, then someone not listed', () => {
    const options = handedOver().findAll('option')
    expect(options.map((option) => option.text())).toEqual(['Choose who is signing', 'Grace Kim', 'Luis Ortega', 'Someone not listed'])
    expect(options[0]?.attributes('disabled')).toBeDefined()
  })

  it('picks someone listed, and clears a name typed before', async () => {
    const wrapper = handedOver({ name: 'Typed name' })
    await wrapper.find('select').setValue('c1')
    expect(wrapper.emitted('contact')).toEqual([['c1']])
    expect(wrapper.emitted('typing')).toEqual([[false]])
    expect(wrapper.emitted('name')).toEqual([['']])
  })

  it('opens the name, the email and the warning for someone not listed', async () => {
    const wrapper = handedOver()
    expect(wrapper.find('input').exists()).toBe(false)
    await wrapper.find('select').setValue('other')
    expect(wrapper.emitted('typing')).toEqual([[true]])
    const typing = handedOver({ typing: true, name: 'Rosa Diaz', email: 'rosa@' })
    expect(typing.find('input[type=email]').exists()).toBe(true)
    expect(typing.text()).toContain('Not an authorized signer')
    expect(typing.find('[role=alert]').exists()).toBe(true)
    expect(handedOver({ typing: true, name: 'Rosa Diaz', email: 'rosa@example.com' }).find('[role=alert]').exists()).toBe(false)
  })

  it('asks for the name straight away when the location lists nobody', () => {
    const wrapper = handedOver({ listed: [] })
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.find('input[type=text]').exists()).toBe(true)
  })
})

describe('who signs on the customer’s own device', () => {
  it('is the person signed in, or someone else allowed there; never a name typed', () => {
    const wrapper = mount(SignerChoice, { props: { self: 'Ana Ruiz', signers, contactId: undefined, typing: false, name: '', email: '' }, global: { plugins: [i18n] } })
    expect(wrapper.findAll('option').map((option) => option.text())).toEqual(['Ana Ruiz', 'Grace Kim', 'Luis Ortega'])
    expect(wrapper.find('input').exists()).toBe(false)
  })
})
