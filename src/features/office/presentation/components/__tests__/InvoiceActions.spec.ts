// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { InvoiceState } from '../../../model/invoice'
import InvoiceActions from '../InvoiceActions.vue'

enableAutoUnmount(afterEach)

const actions = (invoice: InvoiceState) => mount(InvoiceActions, { props: { invoice }, global: { plugins: [i18n] } })

describe('the invoice and Print', () => {
  it.each<InvoiceState>([{ kind: 'loading' }, { kind: 'failed' }, { kind: 'ready', number: '5042', url: 'blob:1', open: 'https://files/5042.pdf' }])('leaves the total to the line above when $kind', (state) => {
    expect(actions(state).text()).not.toContain('$')
  })

  it('names the invoice by its number and opens the PDF in the browser’s viewer', () => {
    const link = actions({ kind: 'ready', number: '5042', url: 'blob:1', open: 'https://files/5042.pdf' }).get('a')
    expect(link.attributes()).toMatchObject({ href: 'https://files/5042.pdf', target: '_blank', rel: 'noopener' })
    expect(link.text()).toBe('View invoice 5042')
  })

  it('prints that PDF', async () => {
    const wrapper = actions({ kind: 'ready', number: '5042', url: 'blob:1', open: 'https://files/5042.pdf' })
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('print')).toEqual([['blob:1']])
  })

  it('offers neither while it is prepared, and only to try again after a failure', async () => {
    expect(actions({ kind: 'loading' }).findAll('a, button')).toHaveLength(0)
    const failed = actions({ kind: 'failed' })
    expect(failed.find('a').exists()).toBe(false)
    await failed.get('button').trigger('click')
    expect(failed.emitted('retry')).toHaveLength(1)
  })
})
