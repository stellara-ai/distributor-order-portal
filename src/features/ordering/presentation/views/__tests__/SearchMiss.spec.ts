// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'

import { i18n } from '@/shared/i18n'
import type { Product } from '../../../model'
import SearchMiss from '../SearchMiss.vue'

enableAutoUnmount(afterEach)

const t = i18n.global.t as (key: string, values?: Record<string, unknown>) => string

/** The products as their names: the rows and cards are the list's own, tested with it. */
const ProductGroups = defineComponent({
  props: { groups: { type: Array, required: true } },
  setup: (props) => () => h('ul', (props.groups as { products: Product[] }[]).flatMap((group) => group.products.map((product) => h('li', product.id)))),
})

const product = (id: string) => ({ id }) as unknown as Product

const miss = (similar: Product[], none = true) =>
  mount(SearchMiss, {
    props: { query: 'mana', none, similar, pictures: false, locked: false, heldNote: () => undefined, disabled: false },
    global: { plugins: [i18n], stubs: { ProductGroups, ColumnHeader: true } },
  })

describe('SearchMiss', () => {
  it('with similar products: no exact match, their count, the products, then asking the office', () => {
    const view = miss([product('banana'), product('malanga')])
    expect(view.text()).toContain(t('order.miss.noExact', { query: 'mana' }))
    expect(view.text()).toContain(t('order.miss.similar'))
    expect(view.text()).toContain(t('order.miss.count', { n: 2 }))
    expect(view.findAll('li').map((li) => li.text())).toEqual(['banana', 'malanga'])
    expect(view.text()).toContain(t('order.request.banner'))
  })

  it('with none: no results, no empty list, only asking the office', () => {
    const view = miss([])
    expect(view.text()).toContain(t('order.miss.none', { query: 'mana' }))
    expect(view.text()).not.toContain(t('order.miss.similar'))
    expect(view.find('li').exists()).toBe(false)
    expect(view.text()).toContain(t('order.request.bannerAlone'))
  })

  it('found only inside other words: no "no results" line, the similar ones and the banner', () => {
    const view = miss([product('banana')], false)
    expect(view.text()).not.toContain(t('order.miss.noExact', { query: 'mana' }))
    expect(view.text()).toContain(t('order.miss.similar'))
  })

  it('Clear search and Request product each say so once', async () => {
    const view = miss([product('banana')])
    await view.get(`button:not([title])`).trigger('click')
    await view.get(`button[title]`).trigger('click')
    expect(view.emitted('clear')).toHaveLength(1)
    expect(view.emitted('ask')).toHaveLength(1)
  })
})
