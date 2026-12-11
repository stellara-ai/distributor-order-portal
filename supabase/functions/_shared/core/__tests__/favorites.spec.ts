import { describe, expect, it } from 'vitest'

import { beforeCutoff, clockAt, dueDay, favoriteTimes, lastWentOut, laterToday, learnedPattern, nextSend, noticeDay, orderedOn, readyFavorites, repeatedOrder, type SentOrder } from '../favorites.ts'
import type { Weekday } from '../ordering.ts'

const zone = 'America/New_York'
// Thursday 2026-12-03, 10:15 in New York (15:15 UTC).
const thursdayMorning = new Date('2026-12-03T15:15:00Z')

describe('the clock where the business is', () => {
  it('gives the local day, weekday and time', () => {
    expect(clockAt(zone, thursdayMorning)).toEqual({ day: '2026-12-03', weekday: 4, time: '10:15' })
  })
  it('is still the day before late in the evening', () => {
    expect(clockAt(zone, new Date('2026-12-04T02:30:00Z'))).toEqual({ day: '2026-12-03', weekday: 4, time: '21:30' })
  })
})

describe('a favorite still to come today', () => {
  const friday = { id: 'f', days: [4, 5] as (4 | 5)[], at: '14:00' }
  it('is on one of its days, before its time', () => {
    expect(laterToday(friday, [], zone, thursdayMorning)).toBe(true)
  })
  it('is not at or after its time, on another day, or set aside today', () => {
    expect(laterToday({ ...friday, at: '10:15' }, [], zone, thursdayMorning)).toBe(false)
    expect(laterToday({ ...friday, days: [5] }, [], zone, thursdayMorning)).toBe(false)
    expect(laterToday(friday, [{ favoriteId: 'f', day: '2026-12-03' }], zone, thursdayMorning)).toBe(false)
    expect(laterToday(friday, [{ favoriteId: 'f', day: '2026-12-02' }], zone, thursdayMorning)).toBe(true)
  })
})

describe('when a schedule is due', () => {
  it('is due on one of its days from its time on', () => {
    expect(dueDay({ days: [4], at: '10:00' }, zone, thursdayMorning)).toBe('2026-12-03')
    expect(dueDay({ days: [4], at: '10:15' }, zone, thursdayMorning)).toBe('2026-12-03')
  })
  it('is not due before its time, nor on another day', () => {
    expect(dueDay({ days: [4], at: '10:30' }, zone, thursdayMorning)).toBeUndefined()
    expect(dueDay({ days: [1, 5], at: '06:00' }, zone, thursdayMorning)).toBeUndefined()
    expect(dueDay({ days: [], at: '06:00' }, zone, thursdayMorning)).toBeUndefined()
  })
})

describe('ordered that day', () => {
  it('counts an order sent that day where the business is', () => {
    expect(orderedOn(['2026-12-03T13:00:00Z'], '2026-12-03', zone)).toBe(true)
  })
  it('does not count one sent the night before, though it is the same day in UTC', () => {
    expect(orderedOn(['2026-12-03T03:00:00Z'], '2026-12-03', zone)).toBe(false)
  })
})

describe('favorites ready to send', () => {
  const monday = { id: 'm', days: [1] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[], at: '08:00' }
  const thursday = { id: 't', days: [4] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[], at: '08:00' }
  const later = { id: 'l', days: [4] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[], at: '11:00' }

  it('are those due today', () => {
    expect(readyFavorites([monday, thursday, later], [], [], zone, thursdayMorning).map((f) => f.id)).toEqual(['t'])
  })
  it('leave out one set aside today, but not one set aside another day', () => {
    expect(readyFavorites([thursday], [{ favoriteId: 't', day: '2026-12-03' }], [], zone, thursdayMorning)).toEqual([])
    expect(readyFavorites([thursday], [{ favoriteId: 't', day: '2026-11-26' }], [], zone, thursdayMorning)).toEqual([thursday])
  })
  it('are none once the location ordered today', () => {
    expect(readyFavorites([thursday], [], ['2026-12-03T14:00:00Z'], zone, thursdayMorning)).toEqual([])
  })
})

describe('the learned pattern', () => {
  // Orders on Mondays and Thursdays at about 10:30, New York time (15:30 UTC), for four weeks.
  const sent = (days: string[], utc = '15:30') => days.map((day) => `${day}T${utc}:00Z`)
  const mondays = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']
  const thursdays = ['2026-11-12', '2026-11-19', '2026-11-26']

  it('finds the weekdays ordered in 3 of the last 4 weeks, and a time an hour before the usual', () => {
    expect(learnedPattern(sent([...mondays, ...thursdays]), zone, thursdayMorning)).toEqual({ days: [1, 4], at: '09:30' })
  })
  it('leaves out a weekday ordered in only 2 weeks', () => {
    expect(learnedPattern(sent([...mondays, '2026-11-19', '2026-11-26']), zone, thursdayMorning)).toEqual({ days: [1], at: '09:30' })
  })
  it('does not count today, nor orders older than four weeks', () => {
    expect(learnedPattern(sent(['2026-10-29', '2026-11-12', '2026-11-19', '2026-12-03']), zone, thursdayMorning)).toBeUndefined()
  })
  it('gives nothing without a usual day', () => {
    expect(learnedPattern([], zone, thursdayMorning)).toBeUndefined()
  })
  it('keeps the time between 06:00 and 20:00', () => {
    expect(learnedPattern(sent(mondays, '11:00'), zone, thursdayMorning)?.at).toBe('06:00')
  })
})

describe('when a notice is told', () => {
  it('is told from its time and for two hours', () => {
    expect(noticeDay({ days: [4], at: '10:00' }, zone, thursdayMorning)).toBe('2026-12-03')
    expect(noticeDay({ days: [4], at: '08:16' }, zone, thursdayMorning)).toBe('2026-12-03')
  })
  it('is not told two hours or more after its time, nor before it', () => {
    expect(noticeDay({ days: [4], at: '08:15' }, zone, thursdayMorning)).toBeUndefined()
    expect(noticeDay({ days: [4], at: '10:30' }, zone, thursdayMorning)).toBeUndefined()
  })
})

describe('a favorite’s time and the ordering cutoff', () => {
  it('offers every half hour before the cutoff, none at or after it', () => {
    const times = favoriteTimes('18:00:00')
    expect(times[0]).toBe('00:00')
    expect(times.at(-1)).toBe('17:30')
    expect(times).not.toContain('18:00')
    expect(beforeCutoff('17:59', '18:00')).toBe(true)
    expect(beforeCutoff('18:00', '18:00')).toBe(false)
  })

  it('offers the whole day where the business has no cutoff', () => {
    expect(favoriteTimes(null)).toHaveLength(48)
    expect(beforeCutoff('23:30', null)).toBe(true)
  })
})

describe('an order worth keeping as a favorite', () => {
  const zone = 'America/New_York'
  const now = new Date('2026-12-09T15:00:00Z')
  // Fridays' deliveries, ordered the Thursday before.
  const friday = (weeksAgo: number, quantities: Record<string, number>): SentOrder => {
    const sent = new Date(Date.UTC(2026, 11, 3 - weeksAgo * 7, 14))
    const delivery = new Date(sent.getTime() + 86_400_000)
    return { sentAt: sent.toISOString(), deliveryDate: delivery.toISOString().slice(0, 10), quantities }
  }

  it('offers an order sent three times, at the quantities sent most often, on its weekday', () => {
    const found = repeatedOrder(
      [friday(0, { milk: 6000, eggs: 2000, bread: 1000 }), friday(1, { milk: 6000, eggs: 2000, bread: 1000 }), friday(2, { milk: 4000, eggs: 2000, bread: 1000 })],
      [],
      zone,
      now,
    )
    expect(found).toEqual({ lines: [{ productId: 'bread', quantity: 1000 }, { productId: 'eggs', quantity: 2000 }, { productId: 'milk', quantity: 6000 }], times: 3, weekday: 5, key: 'bread,eggs,milk' })
  })

  it('counts orders that differ by a product, and leaves out a product seen once', () => {
    const base = { a: 1000, b: 1000, c: 1000, d: 1000, e: 1000 }
    const found = repeatedOrder([friday(0, base), friday(1, { ...base, f: 1000 }), friday(2, base)], [], zone, now)
    expect(found?.times).toBe(3)
    expect(found?.key).toBe('a,b,c,d,e')
  })

  it('offers nothing after two, for a single product, past 8 weeks, or once a favorite holds it', () => {
    const order = { milk: 6000, eggs: 2000 }
    expect(repeatedOrder([friday(0, order), friday(1, order)], [], zone, now)).toBeUndefined()
    expect(repeatedOrder([friday(0, { milk: 1 }), friday(1, { milk: 1 }), friday(2, { milk: 1 })], [], zone, now)).toBeUndefined()
    expect(repeatedOrder([friday(9, order), friday(10, order), friday(11, order)], [], zone, now)).toBeUndefined()
    const kept = [{ lines: [{ productId: 'milk', quantity: 1 }, { productId: 'eggs', quantity: 1 }] }]
    expect(repeatedOrder([friday(0, order), friday(1, order), friday(2, order)], kept, zone, now)).toBeUndefined()
  })
})

describe('when a favorite next goes', () => {
  const weekdaysAtNine = { id: 'f', days: [1, 2, 3, 4, 5] as Weekday[], at: '09:00' }
  it('is later today while its time is still to come', () => {
    expect(nextSend({ ...weekdaysAtNine, at: '11:00' }, [], zone, thursdayMorning)).toEqual({ day: '2026-12-03' })
  })
  it('is its next day once today\'s time has passed, over a weekend', () => {
    expect(nextSend(weekdaysAtNine, [], zone, thursdayMorning)).toEqual({ day: '2026-12-04' })
    expect(nextSend({ ...weekdaysAtNine, days: [1] }, [], zone, thursdayMorning)).toEqual({ day: '2026-12-07' })
  })
  it('passes over a day set aside and says which', () => {
    expect(nextSend(weekdaysAtNine, [{ favoriteId: 'f', day: '2026-12-04' }], zone, thursdayMorning)).toEqual({ day: '2026-12-07', skipped: '2026-12-04' })
    expect(nextSend(weekdaysAtNine, [{ favoriteId: 'other', day: '2026-12-04' }], zone, thursdayMorning)).toEqual({ day: '2026-12-04' })
  })
  it('is a week on when its only day is today and has passed', () => {
    expect(nextSend({ ...weekdaysAtNine, days: [4] }, [], zone, thursdayMorning)).toEqual({ day: '2026-12-10' })
  })
  it('has none without days', () => {
    expect(nextSend({ ...weekdaysAtNine, days: [] }, [], zone, thursdayMorning)).toBeUndefined()
  })
})

describe('when a favorite last went out', () => {
  it('is the last order sent from it, at its time, today', () => {
    expect(lastWentOut({ at: '09:00', lastOrderedAt: '2026-12-03T14:05:00Z' }, [], zone, thursdayMorning)).toEqual({ day: '2026-12-03', time: '09:05', daysAgo: 0 })
  })
  it('is a later day it was sent on its own, at its time', () => {
    expect(lastWentOut({ at: '06:00', lastOrderedAt: '2026-11-30T14:00:00Z' }, ['2026-12-02'], zone, thursdayMorning)).toEqual({ day: '2026-12-02', time: '06:00', daysAgo: 1 })
  })
  it('is nothing when it never went, or went a week ago or more', () => {
    expect(lastWentOut({ at: '09:00' }, [], zone, thursdayMorning)).toBeUndefined()
    expect(lastWentOut({ at: '09:00', lastOrderedAt: '2026-11-26T14:00:00Z' }, [], zone, thursdayMorning)).toBeUndefined()
  })
})
