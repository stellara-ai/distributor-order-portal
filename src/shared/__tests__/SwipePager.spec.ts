// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'

import SwipePager from '../SwipePager.vue'

enableAutoUnmount(afterEach)

const orders = ['a', 'b', 'c', 'd', 'e'].map((reference) => ({ reference }))

function pager(current: string, circular = false) {
  return mount(SwipePager<{ reference: string }>, {
    props: { items: orders, keyOf: (order: { reference: string }) => order.reference, current, circular },
    slots: { default: ({ item, active }: { item: { reference: string }; active: boolean }) => h('p', `${item.reference}${active ? '*' : ''}`) },
    attachTo: document.body,
  })
}
const pages = (wrapper: ReturnType<typeof pager>) => wrapper.findAll('.flex.items-start > div')

describe('the swipe pager', () => {
  it('keeps a page for every item but draws only the one on screen and its neighbours', () => {
    const wrapper = pager('c')
    expect(pages(wrapper)).toHaveLength(5)
    expect(pages(wrapper).map((page) => page.text())).toEqual(['', 'b', 'c*', 'd', ''])
  })

  it('lets only the one on screen be focused, pressed or read aloud', () => {
    const wrapper = pager('c')
    expect(pages(wrapper).map((page) => page.attributes('inert') !== undefined)).toEqual([true, true, false, true, true])
    expect(pages(wrapper)[2]?.attributes('aria-hidden')).toBeUndefined()
    expect(pages(wrapper)[1]?.attributes('aria-hidden')).toBe('true')
  })

  it('draws round the ends when it goes round', () => {
    expect(pages(pager('a', true)).map((page) => page.text())).toEqual(['a*', 'b', '', '', 'e'])
    expect(pages(pager('a')).map((page) => page.text())).toEqual(['a*', 'b', '', '', ''])
  })

  it('draws the new neighbours when the one on screen changes', async () => {
    const wrapper = pager('c')
    await wrapper.setProps({ current: 'd' })
    expect(pages(wrapper).map((page) => page.text())).toEqual(['', '', 'c', 'd*', 'e'])
  })
})
