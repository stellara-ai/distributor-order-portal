import { describe, expect, it } from 'vitest'

import { beforeCutoff, clockAt, dueDay, favoriteTimes, learnedPattern, noticeDay, orderedOn, readyFavorites } from '../favorites.ts'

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
