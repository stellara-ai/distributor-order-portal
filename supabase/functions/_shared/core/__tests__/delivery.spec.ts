import { describe, expect, it } from 'vitest'

import {
  choiceOf,
  type DeliveryTimeSetting,
  deliveryTimeFor,
  latestDeliveryDay,
  mayDeliverOn,
  noDeliveryTimes,
  offeredExactTimes,
  offeredPeriods,
  rangesToFix,
  sameChoice,
} from '../delivery.ts'

const setting: DeliveryTimeSetting = {
  periods: {
    morning: { offered: true, from: '06:00', to: '12:00' },
    afternoon: { offered: false, from: '12:00', to: '17:00' },
    evening: { offered: true, from: '17:00', to: '20:00' },
  },
  exact: { offered: true, from: '06:00', to: '08:00' },
}

describe('what the office lets a chef ask for', () => {
  it('offers the times of day that are on, in order, with their hours', () => {
    expect(offeredPeriods(setting)).toEqual([
      { period: 'morning', from: '06:00', to: '12:00' },
      { period: 'evening', from: '17:00', to: '20:00' },
    ])
  })

  it('offers an exact time every half hour, both ends included', () => {
    expect(offeredExactTimes(setting)).toEqual(['06:00', '06:30', '07:00', '07:30', '08:00'])
  })

  it('starts the half hours at the first hour offered, and never passes the last', () => {
    expect(offeredExactTimes({ ...setting, exact: { offered: true, from: '05:15', to: '06:30' } })).toEqual(['05:15', '05:45', '06:15'])
  })

  it('offers nothing until the office turns something on', () => {
    expect(offeredPeriods(noDeliveryTimes)).toEqual([])
    expect(offeredExactTimes(noDeliveryTimes)).toEqual([])
  })
})

describe('the time kept on an order', () => {
  it('keeps the hours a time of day had when it was asked for', () => {
    expect(deliveryTimeFor({ kind: 'period', period: 'morning' }, setting)).toEqual({
      kind: 'period',
      period: 'morning',
      from: '06:00',
      to: '12:00',
    })
  })

  it('keeps an exact time that is offered', () => {
    expect(deliveryTimeFor({ kind: 'exact', at: '07:30' }, setting)).toEqual({ kind: 'exact', at: '07:30' })
  })

  it.each([
    ['a time of day that is off', { kind: 'period', period: 'afternoon' }],
    ['an exact time outside the hours', { kind: 'exact', at: '08:30' }],
    ['an exact time between the half hours', { kind: 'exact', at: '07:10' }],
  ] as const)('refuses %s', (_name, choice) => {
    expect(deliveryTimeFor(choice, setting)).toBeUndefined()
  })
})

describe('a setting the office cannot save', () => {
  it('names each range that is on and does not end after it starts', () => {
    expect(
      rangesToFix({
        periods: {
          morning: { offered: true, from: '12:00', to: '06:00' },
          afternoon: { offered: false, from: '17:00', to: '12:00' },
          evening: { offered: true, from: '17:00', to: '17:00' },
        },
        exact: { offered: true, from: '06:00', to: '18:00' },
      }),
    ).toEqual(['morning', 'evening'])
  })

  it('has nothing to fix in a good one', () => {
    expect(rangesToFix(setting)).toEqual([])
  })
})

describe('the days an order may ask for', () => {
  const today = '2026-11-23'
  const weekdays = [1, 3, 5] as const

  it('reaches 60 days ahead', () => {
    expect(latestDeliveryDay(today)).toBe('2027-01-22')
  })

  it.each([
    ['2026-11-25', true],
    ['2026-11-24', false],
    ['2026-11-23', false],
    ['2026-11-20', false],
    ['2027-01-22', true],
    ['2027-01-25', false],
  ])('%s: %s', (day, allowed) => {
    expect(mayDeliverOn(day, today, weekdays)).toBe(allowed)
  })
})

describe('the time an order already has', () => {
  const kept = { kind: 'period', period: 'morning', from: '05:00', to: '09:00' } as const

  it('may be kept with its own hours after the office stops offering it', () => {
    expect(deliveryTimeFor({ kind: 'period', period: 'morning' }, noDeliveryTimes, kept)).toEqual(kept)
    expect(deliveryTimeFor({ kind: 'period', period: 'evening' }, noDeliveryTimes, kept)).toBeUndefined()
    expect(offeredPeriods(noDeliveryTimes, kept)).toEqual([{ period: 'morning', from: '05:00', to: '09:00' }])
    expect(offeredExactTimes(noDeliveryTimes, { kind: 'exact', at: '09:30' })).toEqual(['09:30'])
  })

  it('is compared by what was chosen, whatever its hours', () => {
    expect(sameChoice(choiceOf(kept), { kind: 'period', period: 'morning' })).toBe(true)
    expect(sameChoice(choiceOf(undefined), null)).toBe(true)
    expect(sameChoice({ kind: 'exact', at: '09:30' }, { kind: 'exact', at: '10:00' })).toBe(false)
  })
})
