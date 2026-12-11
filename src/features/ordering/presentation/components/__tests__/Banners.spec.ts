// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'

import ConfirmSheet from '@/shared/ConfirmSheet.vue'
import { i18n } from '@/shared/i18n'
import ReadyBanner from '../ReadyBanner.vue'
import SendBanner from '../SendBanner.vue'

enableAutoUnmount(afterEach)

/** The question's sheet, without its motion: opening it is recorded, and its answer is given by the test. */
const opened: string[] = []
const SheetStub = defineComponent({
  props: { title: { type: String, required: true } },
  emits: ['confirm', 'close'],
  setup: (props, { expose }) => expose({ open: () => opened.push(props.title), close: () => undefined }),
  template: '<div />',
})
const global = { plugins: [i18n], stubs: { ConfirmSheet: SheetStub } }
const press = (wrapper: ReturnType<typeof mount>, label: string) => wrapper.get(`button[aria-label="${label}"]`).trigger('click')

describe('a banner above the list', () => {
  it('has only icon actions, each named: open, not today, check and send', async () => {
    const banner = mount(ReadyBanner, { props: { name: 'Weekday order', more: 0, locked: false }, global })
    expect(banner.findAll('button').map((button) => button.text())).toEqual(['', '', ''])
    await press(banner, 'Open the favorite')
    await press(banner, 'Not today')
    await press(banner, 'Check and send')
    expect(Object.keys(banner.emitted())).toEqual(expect.arrayContaining(['open', 'skip', 'use']))
  })

  it('asks before sending a held order, and sends only once confirmed', async () => {
    opened.length = 0
    const banner = mount(SendBanner, { props: { kind: 'held', words: 'Dairy is waiting', busy: false, failed: false, locked: false }, global })
    await press(banner, 'Send it')
    expect(banner.emitted('answer')).toBeUndefined()
    expect(opened).toEqual(['Send this order now?'])
    banner.findAllComponents(ConfirmSheet)[0]?.vm.$emit('confirm')
    expect(banner.emitted('answer')).toEqual([['send']])
    await press(banner, 'Don’t send')
    expect(banner.emitted('answer')?.[1]).toEqual(['dont_send'])
  })

  it('stops today at once, and asks before stopping it sending on its own', async () => {
    opened.length = 0
    const banner = mount(SendBanner, { props: { kind: 'heads_up', words: 'Dairy goes at 9:00', busy: false, failed: false, locked: false }, global })
    await press(banner, 'Stop this one')
    expect(banner.emitted('answer')).toEqual([['stop']])
    await press(banner, 'Stop sending on its own')
    expect(opened).toEqual(['Stop sending on its own?'])
    banner.findAllComponents(ConfirmSheet)[1]?.vm.$emit('confirm')
    expect(banner.emitted('answer')?.[1]).toEqual(['stop_schedule'])
  })
})
