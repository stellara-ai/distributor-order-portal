// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { ConfirmedNotice } from '../../../model/notice'
import ConfirmNotice from '../ConfirmNotice.vue'

enableAutoUnmount(afterEach)

function notice(kind: ConfirmedNotice['kind'] | undefined, props: { online?: boolean; retrying?: boolean; undoing?: boolean; references?: string[] } = {}) {
  const { references = ['1042'], ...rest } = props
  return mount(ConfirmNotice, {
    props: { notice: kind && { kind, references, label: 'Main kitchen · Tomorrow', id: 1 }, floating: true, online: true, retrying: false, undoing: false, ...rest },
    // Floating, it moves to the notice host, which this page does not have: it renders in place here.
    global: { plugins: [i18n], stubs: { teleport: true } },
  })
}

/** Presses the first button, the one that answers the notice; the last closes it. */
const answer = (wrapper: ReturnType<typeof notice>) => wrapper.findAll('button')[0]

describe('the notice after Invoice', () => {
  it('shows nothing when there is nothing to say', () => {
    expect(notice(undefined).findAll('button')).toHaveLength(0)
  })

  it.each(['confirmed', 'undoFailed'] as const)('offers Undo after %s', async (kind) => {
    const wrapper = notice(kind)
    await answer(wrapper)?.trigger('click')
    expect(wrapper.emitted('undo')).toHaveLength(1)
  })

  it('offers to try again after a failure, with a connection and not twice at once', async () => {
    const wrapper = notice('failed')
    await answer(wrapper)?.trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
    expect(answer(notice('failed', { online: false }))?.attributes('disabled')).toBeDefined()
    expect(answer(notice('failed', { retrying: true }))?.attributes('disabled')).toBeDefined()
  })

  it('opens the order the kitchen changed, when it is one', async () => {
    const wrapper = notice('changed')
    await answer(wrapper)?.trigger('click')
    expect(wrapper.emitted('see')).toEqual([['1042']])
    expect(notice('changed', { references: ['1042', '1050'] }).findAll('button')).toHaveLength(1)
  })

  it.each(['moved', 'undone', 'undoExpired'] as const)('only closes after %s', async (kind) => {
    const wrapper = notice(kind)
    expect(wrapper.findAll('button')).toHaveLength(1)
    await answer(wrapper)?.trigger('click')
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
  })

  it('says when the pointer or the keyboard is on it, so it is not taken away', async () => {
    const wrapper = notice('confirmed')
    const box = wrapper.find('.pointer-events-auto')
    await box.trigger('mouseenter')
    await box.trigger('mouseleave')
    expect(wrapper.emitted('hold')).toEqual([[true], [false]])
  })
})
