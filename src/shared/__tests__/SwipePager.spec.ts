// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'

import SwipePager from '../SwipePager.vue'

enableAutoUnmount(afterEach)

const orders = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((reference) => ({ reference }))

function pager(current: string, circular = false) {
  return mount(SwipePager<{ reference: string }>, {
    props: { items: orders, keyOf: (order: { reference: string }) => order.reference, current, circular },
    slots: { default: ({ item, active }: { item: { reference: string }; active: boolean }) => h('p', `${item.reference}${active ? '*' : ''}`) },
    attachTo: document.body,
  })
}
const pages = (wrapper: ReturnType<typeof pager>) => wrapper.findAll('.flex.items-start > div')

describe('the swipe pager', () => {
  it('builds only the pages within reach of a long list, so a phone never runs out of memory', () => {
    const many = Array.from({ length: 212 }, (_, index) => ({ reference: String(index) }))
    const wrapper = mount(SwipePager<{ reference: string }>, {
      props: { items: many, keyOf: (order: { reference: string }) => order.reference, current: '100' },
      slots: { default: ({ item }: { item: { reference: string } }) => h('p', item.reference) },
      attachTo: document.body,
    })
    const all = wrapper.findAll('.flex.items-start > div')
    expect(all).toHaveLength(212)
    expect(all.filter((page) => page.classes().some((name) => name.includes('translate3d'))).length).toBeLessThanOrEqual(7)
    expect(all.filter((page) => page.element.childElementCount > 0).length).toBeLessThanOrEqual(7)
  })

  it('keeps a page for every item but draws only the one on screen and two either side', () => {
    const wrapper = pager('d')
    expect(pages(wrapper)).toHaveLength(7)
    expect(pages(wrapper).map((page) => page.text())).toEqual(['', 'b', 'c', 'd*', 'e', 'f', ''])
  })

  it('lets only the one on screen be focused, pressed or read aloud', () => {
    const wrapper = pager('d')
    expect(pages(wrapper).map((page) => page.attributes('inert') !== undefined)).toEqual([true, true, true, false, true, true, true])
  })

  it('draws round the ends when it goes round', () => {
    expect(pages(pager('a', true)).map((page) => page.text())).toEqual(['a*', 'b', 'c', '', '', 'f', 'g'])
    expect(pages(pager('a')).map((page) => page.text())).toEqual(['a*', 'b', 'c', '', '', '', ''])
  })

  it('goes straight to one chosen from outside, and draws around it', async () => {
    const wrapper = pager('a')
    await wrapper.setProps({ current: 'b' })
    expect(pages(wrapper).map((page) => page.text())).toEqual(['a', 'b*', 'c', 'd', '', '', ''])
  })

  /** The pages scrolled to a place, as the phone reports it: 100 wide each, so page 3 rests at 300. */
  async function scrollTo(wrapper: ReturnType<typeof pager>, left: number) {
    const viewport = wrapper.find('div').element
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 100 })
    Object.defineProperty(viewport, 'scrollLeft', { configurable: true, value: left })
    await wrapper.find('div').trigger('scroll')
  }

  it('says pages are moving from the first scroll toward another, so the screen holds what acts on the order', async () => {
    const wrapper = pager('d')
    await scrollTo(wrapper, 330)
    expect(wrapper.emitted('turning')?.[0]).toEqual([true])
  })

  it('says nothing when pulled past the first or the last, or set where it already rests', async () => {
    const first = pager('a')
    await scrollTo(first, -40)
    expect(first.emitted('turning')).toBeUndefined()
    const last = pager('g')
    await scrollTo(last, 640)
    expect(last.emitted('turning')).toBeUndefined()
    await scrollTo(last, 600)
    expect(last.emitted('turning')).toBeUndefined()
  })
})
