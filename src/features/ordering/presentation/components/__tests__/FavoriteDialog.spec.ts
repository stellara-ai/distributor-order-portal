// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'

import { i18n } from '@/shared/i18n'
import type { SendRecord } from '../../../model'
import FavoriteDialog from '../FavoriteDialog.vue'
import type { FavoriteShown } from '../FavoriteSheet.vue'
import FavoriteSchedule from '../FavoriteSchedule.vue'
import { sendEvent } from '../sendWords'

enableAutoUnmount(afterEach)

const t = i18n.global.t as (key: string, values?: Record<string, unknown>) => string

/** The sheet as a plain box: its heading, body and footer, each given a close. */
const SheetDialog = defineComponent({
  setup(_, { slots, expose }) {
    expose({ open: () => {}, close: () => {} })
    return () => h('div', [slots.header?.({ close: () => {} }), slots.default?.(), h('footer', slots.footer?.({ close: () => {} }))])
  },
})

const favorite: FavoriteShown = {
  id: 'f1',
  name: 'Dairy, every weekday',
  ready: false,
  days: [1, 2, 3, 4, 5],
  at: '09:00',
  lines: [{ id: 'l1', name: 'Whole milk', amount: '24 Gallon', quantity: '24', unit: 'Gallon' }],
  missing: 0,
  autoSend: { on: true, by: 'Ana' },
  sends: [],
}

const dialog = () =>
  mount(FavoriteDialog, {
    props: { favorite, lastSent: 'Never sent', saving: false, failed: false, schedules: true, times: ['09:00', '10:00'], cutoff: '18:00' },
    global: { plugins: [i18n], stubs: { SheetDialog } },
  })

const send = (status: SendRecord['status'], reason: SendRecord['reason']): SendRecord => ({
  id: 's',
  favoriteId: 'f1',
  favoriteName: 'Dairy',
  day: '2026-12-11',
  deliveryDate: null,
  status,
  reason,
  reference: status === 'sent' ? '1050' : null,
  existing: null,
  setBy: 'Ana',
  asked: [],
  answeredBy: 'Luis',
  answeredAt: null,
})

describe('a saved order on a desk', () => {
  it('words its days and time by what they do, and never says nothing sends while it does', () => {
    const schedule = (auto: boolean) =>
      mount(FavoriteSchedule, { props: { auto, autoSend: { on: auto }, saving: false, times: ['09:00'], cutoff: null, days: [1], at: '09:00' }, global: { plugins: [i18n] } })
    const on = schedule(true).text()
    expect(on).toContain('Order days')
    expect(on).toContain('Send time')
    expect(on).not.toContain('Nothing sends by itself')
    const off = schedule(false).text()
    expect(off).toContain('Ready to review on')
    expect(off).toContain('Available from')
    expect(off).toContain('Nothing sends by itself')
  })

  it('offers Done until something changes, then Cancel and Save changes; a new name waits for Save', async () => {
    const wrapper = dialog()
    expect(wrapper.get('footer').text()).toContain('Done')
    await wrapper.get('button[aria-label^="Rename"]').trigger('click')
    const field = wrapper.get('input')
    await field.setValue('Dairy run')
    await field.trigger('keydown', { key: 'Enter' })
    expect(wrapper.text()).toContain('Dairy run')
    expect(wrapper.get('footer').text()).toContain('Save changes')
    expect(wrapper.get('footer').text()).toContain('Cancel')
    expect(wrapper.emitted('save')).toBeUndefined()
  })

  it('drops a name being typed on Escape', async () => {
    const wrapper = dialog()
    await wrapper.get('button[aria-label^="Rename"]').trigger('click')
    await wrapper.get('input').setValue('Something else')
    await wrapper.get('input').trigger('keydown', { key: 'Escape' })
    expect(wrapper.text()).toContain('Dairy, every weekday')
    expect(wrapper.get('footer').text()).toContain('Done')
  })

  it('asks before removing', async () => {
    const wrapper = dialog()
    const remove = wrapper.findAll('footer button').find((button) => button.text() === 'Remove saved order')
    await remove?.trigger('click')
    expect(wrapper.get('footer').text()).toContain('Remove this saved order?')
    expect(wrapper.emitted('remove')).toBeUndefined()
  })
})

describe('a send as a step of its history', () => {
  it('splits what became of it from why', () => {
    expect(sendEvent(t, send('sent', null))).toMatchObject({ title: 'Sent', detail: 'Order 1050', tone: 'ok' })
    expect(sendEvent(t, send('not_sent', 'answered_no'))).toMatchObject({ title: 'Not sent', detail: 'Luis said no.', icon: 'person' })
    expect(sendEvent(t, send('not_sent', 'cutoff_passed'))).toMatchObject({ title: 'Not sent', detail: 'Ordering had closed.', tone: 'waiting' })
  })
})
