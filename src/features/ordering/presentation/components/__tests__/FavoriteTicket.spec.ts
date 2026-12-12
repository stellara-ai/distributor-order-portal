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
  it('shows three rows: next order with its time, its days, and its last order', () => {
    const card = make({ auto: true, schedule: 'Mon–Fri', time: '9:00 AM', next: 'tomorrow', last: 'yesterday' })
    expect(card.findAll('dt').map((term) => term.text())).toEqual(['Next order', 'Schedule', 'Last ordered'])
    expect(card.findAll('dd').map((value) => value.text())).toEqual(['tomorrow · 9:00 AM', 'Mon–Fri', 'yesterday'])
  })
  it('puts a green check beside its last order when that was today', () => {
    expect(make({ last: 'today', lastToday: true }).find('dd .text-ok').exists()).toBe(true)
    expect(make({ last: 'yesterday' }).find('dd .text-ok').exists()).toBe(false)
  })
  it('with no schedule, keeps the three rows, a dash where they do not apply', () => {
    expect(make({ last: 'yesterday' }).findAll('dd').map((value) => value.text())).toEqual(['—', '—', 'yesterday'])
  })
  it('says Never when it never went out, and which day was passed over', () => {
    expect(make().findAll('dd').map((value) => value.text())).toEqual(['—', '—', 'Never'])
    expect(make({ auto: true, schedule: 'Mon–Fri', next: 'Tue, Dec 15', skipped: 'Mon, Dec 14' }).text()).toContain('Mon, Dec 14 skipped')
  })
  it('for someone who may only look, is shown locked: no details, no use, no Add to basket', async () => {
    const card = make({ viewOnly: true })
    expect(card.find('[aria-label="Details of “Weekday order”"]').exists()).toBe(false)
    expect(card.get('[aria-label="Use “Weekday order”"]').attributes('disabled')).toBeDefined()
    expect(card.find('.ui-photo-cta').exists()).toBe(false)
    await card.get('[aria-label="Use “Weekday order”"]').trigger('click')
    expect(card.emitted('review')).toBeUndefined()
  })
  it('says its total under its picture, where it has one, and how many products', () => {
    expect(make({ total: '$698.66', count: 5 }).text()).toContain('$698.66')
    expect(make({ count: 1 }).text()).toContain('1 product')
    expect(make({ count: 5 }).text()).toContain('5 products')
  })
  it('with no photos, shows the one placeholder drawing, still under the mouse, whatever the count', () => {
    for (const count of [4, 13]) {
      const card = make({ photos: [], count })
      expect(card.findAll('img')).toHaveLength(0)
      expect(card.findAll('.ui-placeholder')).toHaveLength(1)
      expect(card.find('.ui-zoom .ui-placeholder').exists()).toBe(false)
    }
  })
  it('marks Auto and Scheduled with their own colors', () => {
    expect(make({ schedule: 'Mon', time: '9:00 AM', auto: true }).get('[data-mark]').attributes('data-mark')).toBe('auto')
    expect(make({ schedule: 'Mon', time: '9:00 AM' }).get('[data-mark]').attributes('data-mark')).toBe('scheduled')
  })
  it('is used from its picture, and its ••• opens its details', async () => {
    const card = make()
    await card.get('[aria-label="Use “Weekday order”"]').trigger('click')
    await card.get('[aria-label="Details of “Weekday order”"]').trigger('click')
    expect(card.emitted('review')).toHaveLength(1)
    expect(card.emitted('edit')).toHaveLength(1)
  })
  it('marks one that sends on its own Auto over its picture, saying what that means; one only scheduled, Scheduled', () => {
    const auto = make({ schedule: 'Mon', time: '9:00 AM', auto: true })
    expect(auto.get('[role="img"]').attributes('aria-label')).toBe('Sends on its own')
    expect(auto.get('[role="img"]').text()).toBe('Auto-order')
    expect(make({ schedule: 'Mon', time: '9:00 AM' }).text()).toContain('Scheduled')
    expect(make().text()).not.toContain('Scheduled')
    expect(make().find('[role="img"]').exists()).toBe(false)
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
