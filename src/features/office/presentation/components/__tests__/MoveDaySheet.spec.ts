// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { OfficeOrder } from '../../../model'
import MoveDaySheet from '../MoveDaySheet.vue'

enableAutoUnmount(afterEach)

const order: OfficeOrder = {
  reference: '1086',
  invoiced: false,
  locationId: 'kitchen',
  location: { id: 'kitchen', name: 'Main kitchen', clientName: 'The hospital group' },
  placedBy: { name: 'Ana Ruiz', email: 'ana@example.com' },
  sentAt: '2026-12-03T15:00:00Z',
  deliveryDate: '2026-12-07',
  moved: { from: '2026-12-05', at: '2026-12-04T15:00:00Z' },
  status: 'sent',
  revision: 2,
  lines: [],
  requests: [],
  note: '',
}

async function opened() {
  const wrapper = mount(MoveDaySheet, {
    props: { order, today: '2026-12-04', deliveryWeekdays: [0, 1, 2, 3, 4, 5, 6] },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  wrapper.vm.open()
  await flushPromises()
  const day = (n: number) => document.querySelectorAll<HTMLButtonElement>('dialog[open] tbody button')[n - 1]
  const commit = () => [...document.querySelectorAll<HTMLButtonElement>('dialog[open] button')].at(-1)
  return { wrapper, day, commit }
}

describe('the office moving an order to another day', () => {
  it('says what is set now and the day the customer asked for', async () => {
    await opened()
    expect(document.querySelector('dialog[open]')?.textContent).toContain('Now Mon Dec 7 · Asked for Sat Dec 5')
  })

  it('a tap only picks the day; the button names the move and makes it', async () => {
    const { wrapper, day, commit } = await opened()
    expect(commit()?.disabled).toBe(true)
    day(8)?.click()
    await flushPromises()
    expect(wrapper.emitted('move')).toBeUndefined()
    expect(commit()?.textContent?.trim()).toBe('Move to Tue Dec 8')
    commit()?.click()
    await flushPromises()
    expect(wrapper.emitted('move')).toEqual([['2026-12-08']])
  })

  it('picking the day it is on again moves nothing', async () => {
    const { day, commit } = await opened()
    day(8)?.click()
    await flushPromises()
    day(7)?.click()
    await flushPromises()
    expect(commit()?.disabled).toBe(true)
  })
})
