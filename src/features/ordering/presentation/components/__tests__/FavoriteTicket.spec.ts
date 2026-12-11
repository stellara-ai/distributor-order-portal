// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import { i18n } from '@/shared/i18n'
import FavoriteTicket from '../FavoriteTicket.vue'

const base = { id: 'f', name: 'Weekday order', ready: false, auto: false, photos: ['a.jpg', 'b.jpg'], count: 2, locked: false }
const make = (props: Partial<typeof base> & Record<string, unknown> = {}) => mount(FavoriteTicket, { props: { ...base, ...props }, global: { plugins: [i18n] } })

describe('a favorite as a picture card', () => {
  it('shows its photos and no product list; the last tile counts the rest', () => {
    const card = make({ photos: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg'], count: 13 })
    expect(card.findAll('img')).toHaveLength(6)
    expect(card.find('ul').exists()).toBe(false)
    expect(card.text()).toContain('+7')
  })
  it('says it sends on its own, its days and when it next sends', () => {
    const card = make({ auto: true, schedule: 'Mon–Fri · 9:00 AM', next: 'tomorrow' })
    expect(card.text()).toContain('Sends on its own')
    expect(card.text()).toContain('Mon–Fri · 9:00 AM')
    expect(card.text()).toContain('Next: tomorrow')
  })
  it('says which day was passed over', () => {
    expect(make({ auto: true, schedule: 'Mon–Fri · 9:00 AM', next: 'Tue, Dec 15', skipped: 'Mon, Dec 14' }).text()).toContain('Skipped Mon, Dec 14 · next Tue, Dec 15')
  })
  it('opens from its photos and its name, and acts by its round icons', async () => {
    const card = make()
    await card.get('[aria-label="Open the favorite: Weekday order"]').trigger('click')
    await card.get('[aria-label="Use “Weekday order”"]').trigger('click')
    await card.get('[aria-label="Name and days of Weekday order"]').trigger('click')
    await card.get('[aria-label="Remove “Weekday order”"]').trigger('click')
    expect(Object.keys(card.emitted())).toEqual(expect.arrayContaining(['open', 'review', 'edit', 'remove']))
  })
  it('chosen, takes the outline, never the fill', () => {
    const card = make({ chosen: true })
    expect(card.get('article').classes()).toContain('ui-chosen-ring')
    expect(card.get('article').classes()).not.toContain('ui-chosen-card')
  })
})
