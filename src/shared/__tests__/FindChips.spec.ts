// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import FindChips from '../FindChips.vue'
import { i18n } from '../i18n'

enableAutoUnmount(afterEach)

const plain = { statuses: [], sort: 'delivery' as const, descending: true }
const chips = (props: Record<string, unknown>) => mount(FindChips, { props: { chips: [], matches: 21, sortLine: 'Delivery day, newest first', ...props }, global: { plugins: [i18n] } })

describe('a saved view under the views', () => {
  it('says its own filters in words, never as chips', () => {
    const shown = chips({ base: 'Coral Gables Hospital, Invoiced: Last month', view: 'edit' })
    expect(shown.text()).toContain('Coral Gables Hospital, Invoiced: Last month')
    expect(shown.findAll('[aria-label]').length).toBe(0)
  })

  it('shows only what is added on top, and offers to update the view', async () => {
    const shown = chips({ base: 'Coral Gables Hospital', view: 'edit', update: true, chips: [{ label: 'Late', without: plain }] })
    expect(shown.findAll('button').map((button) => button.text())).toEqual(['Late', 'Update view', 'Edit view'])
    await shown.findAll('button')[1]?.trigger('click')
    expect(shown.emitted('update')).toHaveLength(1)
  })
})
