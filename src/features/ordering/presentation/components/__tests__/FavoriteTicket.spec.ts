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
  it('shows four even columns: auto, last, next and its days', () => {
    const card = make({ auto: true, schedule: 'Mon–Fri · 9:00 AM', next: 'tomorrow', last: 'yesterday' })
    expect(card.get('[role="img"]').attributes('aria-label')).toBe('Sends on its own')
    expect(card.findAll('dt').map((term) => term.text())).toEqual(['Auto', 'Last order', 'Next order', 'Schedule'])
    expect(card.findAll('dd').map((value) => value.text())).toEqual(['', 'yesterday', 'tomorrow', 'Mon–Fri · 9:00 AM'])
  })
  it('says a dash where there is nothing, a circled x when it does not send itself, and which day was passed over', () => {
    const card = make()
    expect(card.findAll('dd').map((value) => value.text())).toEqual(['', '—', '—', '—'])
    expect(card.get('[role="img"]').attributes('aria-label')).toBe('Does not send on its own')
    expect(make({ auto: true, next: 'Tue, Dec 15', skipped: 'Mon, Dec 14' }).text()).toContain('Mon, Dec 14 skipped')
  })
  it('is used from its picture, and its ••• opens its details', async () => {
    const card = make()
    await card.get('[aria-label="Use “Weekday order”"]').trigger('click')
    await card.get('[aria-label="Details of “Weekday order”"]').trigger('click')
    expect(card.emitted('review')).toHaveLength(1)
    expect(card.emitted('edit')).toHaveLength(1)
  })
  it('badges a scheduled favorite over its picture, and one that sends on its own as such', () => {
    expect(make({ schedule: 'Mon · 9:00 AM' }).text()).toContain('Scheduled')
    expect(make({ schedule: 'Mon · 9:00 AM', auto: true }).text()).toContain('Sends on its own')
    expect(make().text()).not.toContain('Scheduled')
  })
  it('says who created it, when known', () => {
    expect(make({ madeBy: 'Ana' }).text()).toContain('Created by Ana')
    expect(make().text()).not.toContain('Created by')
  })
  it('cannot be used while the order is locked', () => {
    expect(make({ locked: true }).get('[aria-label="Use “Weekday order”"]').attributes('disabled')).toBeDefined()
  })
  it('chosen, takes the outline, never the fill', () => {
    const card = make({ chosen: true })
    expect(card.get('article').classes()).toEqual(expect.arrayContaining(['ui-picture-card', 'ui-chosen-ring']))
    expect(card.get('article').classes()).not.toContain('ui-chosen-card')
  })
})
