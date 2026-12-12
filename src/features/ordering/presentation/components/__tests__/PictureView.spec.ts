// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '@/shared/i18n'
import type { Product } from '../../../model'
import CategoryRail from '../CategoryRail.vue'
import LookSwitch from '../LookSwitch.vue'
import ProductTile from '../ProductTile.vue'

// A touch screen: the number pad types the quantity.
vi.mock('@/shared/pointer', () => ({ typesIn: false }))

enableAutoUnmount(afterEach)

const milk: Product = { id: 'milk', categoryId: 'dairy', name: { en: 'Whole milk', es: 'Leche entera' }, unit: { en: 'Gallon', es: 'Galón' }, unitPrice: 419, photo: 'milk.jpg' }
const global = { plugins: [i18n] }

describe('a product as a picture card', () => {
  it('shows its photo, name, unit and price, and takes the usual quantity in one tap', async () => {
    const card = mount(ProductTile, { props: { product: milk, quantity: 0, usualQuantity: 6000, editing: false, locked: false }, global })
    expect(card.find('img').attributes('src')).toBe('milk.jpg')
    expect(card.text()).toContain('Whole milk')
    expect(card.text()).toContain('Gallon')
    expect(card.text()).toContain('$4.19')
    await card.find('button[title="Usual"]').trigger('click')
    expect(card.emitted('change')).toEqual([[6000]])
  })

  it('keeps its place with a quiet box when the photo fails', async () => {
    const card = mount(ProductTile, { props: { product: milk, quantity: 0, editing: false, locked: false }, global })
    await card.find('img').trigger('error')
    expect(card.find('img').exists()).toBe(false)
    expect(card.find('.aspect-\\[4\\/3\\] svg').exists()).toBe(true)
  })

  it('cannot be changed while a send is being settled', async () => {
    const card = mount(ProductTile, { props: { product: milk, quantity: 2000, usualQuantity: 6000, editing: false, locked: true }, global })
    for (const button of card.findAll('button')) await button.trigger('click')
    expect(card.emitted('change')).toBeUndefined()
  })

  it('opens the number pad over the card while typing', () => {
    const card = mount(ProductTile, { props: { product: milk, quantity: 0, editing: true, locked: false }, global })
    expect(card.find('.absolute').exists()).toBe(true)
  })
})

describe('list or pictures', () => {
  it('says which is chosen and switches', async () => {
    const look = mount(LookSwitch, { props: { modelValue: 'list' as const }, global })
    const [list, pictures] = look.findAll('button')
    expect(list?.attributes('aria-pressed')).toBe('true')
    expect(pictures?.attributes('title')).toBe('Pictures')
    await pictures?.trigger('click')
    expect(look.emitted('update:modelValue')).toEqual([['pictures']])
  })
})

describe('category rail', () => {
  it('chooses a category, and tapping the chosen one again shows all', async () => {
    const rail = mount(CategoryRail, { props: { categories: [{ id: 'produce', name: 'Produce' }], chosen: 'produce' }, global })
    const buttons = rail.findAll('button')
    expect(buttons.map((button) => button.text())).toEqual(['All', 'Produce'])
    expect(buttons[1]?.classes()).toContain('ui-chosen')
    await buttons[1]?.trigger('click')
    await buttons[0]?.trigger('click')
    expect(rail.emitted('choose')).toEqual([[undefined], [undefined]])
  })
})
