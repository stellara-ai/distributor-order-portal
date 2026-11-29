// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import QueueProgress from '../QueueProgress.vue'

enableAutoUnmount(afterEach)

const bar = (props: { invoiced: number; waiting: number; position?: number }) => mount(QueueProgress, { props, global: { plugins: [i18n] } })
const segments = (wrapper: ReturnType<typeof bar>) => wrapper.findAll('[role="progressbar"] span').map((segment) => (segment.classes('bg-brand') ? 'here' : 'waiting'))

describe('the queue’s progress', () => {
  it('says where the one on screen stands among those waiting, and how many are invoiced', () => {
    const text = bar({ invoiced: 3, waiting: 5, position: 2 }).text()
    expect(text).toContain('2 of 5 to invoice')
    expect(text).toContain('3 invoiced')
  })

  it('has one segment per order waiting, so the bar counts what the words count', () => {
    expect(segments(bar({ invoiced: 3, waiting: 5, position: 2 }))).toEqual(['waiting', 'here', 'waiting', 'waiting', 'waiting'])
  })

  it('tells a screen reader the same words, and the same numbers', () => {
    const progress = bar({ invoiced: 3, waiting: 5, position: 2 }).find('[role="progressbar"]')
    expect(progress.attributes('aria-label')).toBe('2 of 5 to invoice')
    expect([progress.attributes('aria-valuenow'), progress.attributes('aria-valuemax')]).toEqual(['2', '5'])
  })

  it('fills up to the one on screen when the segments would be too thin', () => {
    const wrapper = bar({ invoiced: 10, waiting: 40, position: 10 })
    expect(wrapper.findAll('[role="progressbar"] span')).toHaveLength(0)
    expect(wrapper.find('[role="progressbar"] .bg-brand').attributes('style')).toContain('width: 25%')
  })

  it('says how many were invoiced once nothing waits', () => {
    const wrapper = bar({ invoiced: 8, waiting: 0 })
    expect(wrapper.text()).toContain('8 of 8 invoiced')
    expect(wrapper.find('[role="progressbar"] .bg-ok').attributes('style')).toContain('width: 100%')
  })
})
