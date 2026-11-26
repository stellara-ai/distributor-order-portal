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

function handedOver(contactId: string | undefined, name = '') {
  return mount(SignerChoice, { props: { self: undefined, signers, contactId, name }, global: { plugins: [i18n] } })
}

describe('who signs on the business\'s phone', () => {
  it('clears and closes "Someone else" when a listed person is chosen', async () => {
    const wrapper = handedOver(undefined, 'Typed name')
    await wrapper.findAll('button')[0]?.trigger('click')
    expect(wrapper.emitted('contact')).toEqual([['c1']])
    expect(wrapper.emitted('name')).toEqual([['']])
  })

  it('keeps "Someone else" closed while someone listed is chosen, and opens it when they are tapped again', async () => {
    const chosen = handedOver('c1')
    expect(chosen.find('input').attributes('disabled')).toBeDefined()
    await chosen.findAll('button')[0]?.trigger('click')
    expect(chosen.emitted('contact')).toEqual([[undefined]])
    expect(chosen.emitted('name')).toBeUndefined()
    expect(handedOver(undefined).find('input').attributes('disabled')).toBeUndefined()
  })
})
