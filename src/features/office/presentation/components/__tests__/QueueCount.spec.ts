// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import QueueCount from '../QueueCount.vue'

enableAutoUnmount(afterEach)

const count = (props: { invoiced: number; waiting: number; position?: number }) => mount(QueueCount, { props, global: { plugins: [i18n] } })
const shown = (wrapper: ReturnType<typeof count>) => wrapper.findAll(':not(.sr-only)').filter((part) => part.element.children.length === 0).map((part) => part.text())

describe('where the office is in the queue', () => {
  it('counts as phones count pages, with the day’s invoiced beside it', () => {
    expect(shown(count({ invoiced: 3, waiting: 10, position: 1 }))).toEqual(['1 / 10', '3 invoiced'])
  })

  it('reads the same for hundreds of orders', () => {
    expect(shown(count({ invoiced: 0, waiting: 240, position: 17 }))).toEqual(['17 / 240'])
  })

  it('tells a screen reader in words', () => {
    expect(count({ invoiced: 3, waiting: 10, position: 2 }).find('.sr-only').text()).toBe('Order 2 of 10 to invoice')
  })

  it('says only how many were invoiced once nothing waits', () => {
    expect(count({ invoiced: 8, waiting: 0 }).text()).toBe('8 invoiced')
  })
})
