// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { type SessionSource, sessionSourceKey } from '../../../data/source'
import { SignInError } from '../../../model'
import { useLinkSignIn } from '../useLinkSignIn'

enableAutoUnmount(afterEach)

const token = 'f'.repeat(56)

function open(fragment: string, signInWithLink = vi.fn<SessionSource['signInWithLink']>().mockResolvedValue({ id: 'ana', email: 'ana@example.com' })) {
  const onSignedIn = vi.fn()
  const Screen = defineComponent({ setup: () => ({ link: useLinkSignIn(fragment, onSignedIn) }), render: () => h('div') })
  const wrapper = mount(Screen, { global: { provide: { [sessionSourceKey as symbol]: { signInWithLink } } } })
  return { signInWithLink, onSignedIn, link: wrapper.vm.link }
}

describe('signing in with a link', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined))
  afterEach(() => vi.restoreAllMocks())

  it('does nothing until the tap: a scanner or a preview that opens the page spends nothing', async () => {
    const { signInWithLink, link, onSignedIn } = open(`#${token}`)
    expect(signInWithLink).not.toHaveBeenCalled()
    await link.signIn()
    expect(signInWithLink).toHaveBeenCalledWith(token)
    expect(onSignedIn).toHaveBeenCalledWith({ id: 'ana', email: 'ana@example.com' })
  })

  it('says at once that a link without a token will not work', () => {
    const { link } = open('#')
    expect(link.problem.value).toBe('wrongCode')
  })

  it('says why it did not sign in, and signs in once at most however often it is tapped', async () => {
    const used = vi.fn<SessionSource['signInWithLink']>().mockRejectedValue(new SignInError('wrongCode'))
    const { link, onSignedIn } = open(`#${token}`, used)
    await Promise.all([link.signIn(), link.signIn()])
    expect(used).toHaveBeenCalledTimes(1)
    expect(link.problem.value).toBe('wrongCode')
    expect(onSignedIn).not.toHaveBeenCalled()
  })
})
