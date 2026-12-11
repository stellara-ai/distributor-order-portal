// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import CategoryChips from '../CategoryChips.vue'
import FavoriteButton from '../FavoriteButton.vue'
import FavoriteOffer from '../FavoriteOffer.vue'

enableAutoUnmount(afterEach)

const categories = [
  { id: 'produce', name: 'Produce' },
  { id: 'dairy', name: 'Dairy' },
]

describe('category chips', () => {
  it('shows All chosen when no category is', () => {
    const chips = mount(CategoryChips, { props: { categories }, global: { plugins: [i18n] } })
    const buttons = chips.findAll('button')
    expect(buttons.map((button) => button.text())).toEqual(['All', 'Produce', 'Dairy'])
    expect(buttons[0]?.attributes('aria-pressed')).toBe('true')
    expect(buttons[1]?.attributes('aria-pressed')).toBe('false')
  })

  it('chooses a category, and tapping the chosen one again shows all', async () => {
    const chips = mount(CategoryChips, { props: { categories, chosen: 'dairy' }, global: { plugins: [i18n] } })
    await chips.findAll('button')[1]?.trigger('click')
    await chips.findAll('button')[2]?.trigger('click')
    await chips.findAll('button')[0]?.trigger('click')
    expect(chips.emitted('choose')).toEqual([['produce'], [undefined], [undefined]])
  })
})

describe('save as favorite', () => {
  it('offers to save, then says it was saved', async () => {
    const button = mount(FavoriteButton, { props: { state: 'can' }, global: { plugins: [i18n] } })
    expect(button.text()).toBe('Save as favorite')
    await button.find('button').trigger('click')
    expect(button.emitted('save')).toHaveLength(1)
    await button.setProps({ state: 'saved' })
    expect(button.find('button').exists()).toBe(false)
    expect(button.text()).toBe('Saved as a favorite')
  })

  it('offers to update the favorite the order came from, says when it did, and when it failed', async () => {
    const button = mount(FavoriteButton, { props: { state: 'update' }, global: { plugins: [i18n] } })
    expect(button.text()).toBe('Update favorite')
    await button.setProps({ state: 'updateFailed' })
    expect(button.find('[role="alert"]').exists()).toBe(true)
    await button.setProps({ state: 'updated' })
    expect(button.text()).toBe('Favorite updated')
  })
})

describe('an order offered as a favorite', () => {
  it('says how often it was sent and which products, and keeps it or not', async () => {
    const offer = mount(FavoriteOffer, { props: { times: 4, names: ['Milk', 'Eggs', 'Bread'], more: 5, saving: false }, global: { plugins: [i18n] } })
    expect(offer.text()).toContain('You have sent this order 4 times.')
    expect(offer.text()).toContain('Milk, Eggs, Bread and 5 more')
    await offer.get('button[aria-label="Keep it"]').trigger('click')
    await offer.get('button[aria-label="No thanks"]').trigger('click')
    expect(offer.emitted('accept')).toHaveLength(1)
    expect(offer.emitted('close')).toHaveLength(1)
  })
})
