// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { type SessionSource, sessionSourceKey } from '../../../data/source'
import { safeRedirect, SignInError } from '../../../model'
import { RESEND_MS, useSignIn } from '../useSignIn'

enableAutoUnmount(afterEach)

function open() {
  const requestCode = vi.fn<SessionSource['requestCode']>().mockResolvedValue()
  const verifyCode = vi.fn<SessionSource['verifyCode']>().mockResolvedValue({ id: 'ana', email: 'ana@example.com' })
  const onSignedIn = vi.fn()
  const Screen = defineComponent({ setup: () => ({ form: useSignIn(onSignedIn) }), render: () => h('div') })
  const wrapper = mount(Screen, { global: { provide: { [sessionSourceKey as symbol]: { requestCode, verifyCode } } } })
  return { requestCode, verifyCode, onSignedIn, form: wrapper.vm.form }
}

describe('signing in', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('asks for a code, then signs in with it, however both are typed', async () => {
    const { form, requestCode, verifyCode, onSignedIn } = open()
    await form.requestCode('  Ana@Example.com ', 'email')
    expect(requestCode).toHaveBeenCalledWith('ana@example.com', 'email')
    expect([form.step.value, form.sentBy.value]).toEqual(['code', 'email'])
    await form.verifyCode(' 123 456 ')
    expect(verifyCode).toHaveBeenCalledWith('ana@example.com', '123456')
    expect(onSignedIn).toHaveBeenCalledWith({ id: 'ana', email: 'ana@example.com' })
  })

  it('stays on the step that failed, and says why', async () => {
    const { form, requestCode, verifyCode, onSignedIn } = open()
    requestCode.mockRejectedValueOnce(new SignInError('tooMany'))
    await form.requestCode('ana@example.com', 'email')
    expect([form.step.value, form.problem.value]).toEqual(['email', 'tooMany'])
    await form.requestCode('ana@example.com', 'email')
    expect(form.problem.value).toBeUndefined()
    verifyCode.mockRejectedValueOnce(new SignInError('wrongCode'))
    await form.verifyCode('000000')
    expect([form.step.value, form.problem.value]).toEqual(['code', 'wrongCode'])
    expect(onSignedIn).not.toHaveBeenCalled()
  })

  it('sends one code for two quick presses, and another only after a minute', async () => {
    const { form, requestCode } = open()
    await Promise.all([form.requestCode('ana@example.com', 'text'), form.requestCode('ana@example.com', 'text')])
    expect(requestCode).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(RESEND_MS - 1)
    expect(form.canResend.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(form.canResend.value).toBe(true)
  })
})

describe('a code by text', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('sends again the way it was chosen, or by email instead, once the minute is up', async () => {
    const { form, requestCode } = open()
    await form.requestCode('ana@example.com', 'text')
    expect(form.sentBy.value).toBe('text')
    vi.advanceTimersByTime(RESEND_MS)
    await form.resend()
    expect(requestCode).toHaveBeenLastCalledWith('ana@example.com', 'text')
    vi.advanceTimersByTime(RESEND_MS)
    await form.emailInstead()
    expect(requestCode).toHaveBeenLastCalledWith('ana@example.com', 'email')
    expect(form.sentBy.value).toBe('email')
  })
})

describe('where signing in leads', () => {
  it.each([
    ['/office/orders/1043?x=1', '/office/orders/1043?x=1'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    ['javascript:alert(1)', '/'],
    [undefined, '/'],
    [['/a'], '/'],
  ])('%j opens %s', (wanted, opened) => expect(safeRedirect(wanted)).toBe(opened))
})
