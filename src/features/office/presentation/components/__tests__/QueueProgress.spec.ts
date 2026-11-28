// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import QueueProgress from '../QueueProgress.vue'

enableAutoUnmount(afterEach)

const bar = (props: { invoiced: number; waiting: number; position?: number }) => mount(QueueProgress, { props, global: { plugins: [i18n] } })
const segments = (wrapper: ReturnType<typeof bar>) => wrapper.findAll('[role="progressbar"] span').map((segment) => segment.classes().find((name) => name.startsWith('bg-')))

describe('the queue’s progress', () => {
  it('says where the one on screen stands among those waiting, and how many are invoiced', () => {
    const text = bar({ invoiced: 3, waiting: 5, position: 2 }).text()
    expect(text).toContain('2 of 5 to invoice')
    expect(text).toContain('3 invoiced')
  })

  it('has a segment per order: invoiced, the one on screen, waiting', () => {
    expect(segments(bar({ invoiced: 2, waiting: 3, position: 2 }))).toEqual(['bg-ok', 'bg-ok', 'bg-well', 'bg-brand', 'bg-well'])
  })

  it('fills the bar instead when the segments would be too thin', () => {
    const wrapper = bar({ invoiced: 10, waiting: 30, position: 1 })
    expect(wrapper.findAll('[role="progressbar"] span')).toHaveLength(0)
    expect(wrapper.find('[role="progressbar"] .bg-ok').attributes('style')).toContain('width: 25%')
  })

  it('says the day’s total once nothing waits', () => {
    expect(bar({ invoiced: 8, waiting: 0 }).text()).toContain('8 of 8 invoiced')
  })

  it('tells screen readers the day’s progress', () => {
    const progress = bar({ invoiced: 3, waiting: 5, position: 1 }).find('[role="progressbar"]')
    expect(progress.attributes('aria-label')).toBe('3 of 8 invoiced')
    expect(progress.attributes('aria-valuenow')).toBe('3')
  })
})
