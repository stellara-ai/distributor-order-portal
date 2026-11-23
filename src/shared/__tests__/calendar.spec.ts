import { describe, expect, it } from 'vitest'

import { monthWeeks, shiftDay, shiftMonth } from '../calendar'

describe('a month on the calendar', () => {
  it('is whole weeks from Sunday, empty outside the month', () => {
    const weeks = monthWeeks('2026-11')
    expect(weeks).toHaveLength(5)
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(weeks[0]?.[0]).toBe('2026-11-01')
    expect(weeks[4]).toEqual(['2026-11-29', '2026-11-30', null, null, null, null, null])
  })

  it('handles a leap February', () => {
    expect(monthWeeks('2028-02').flat().filter(Boolean)).toHaveLength(29)
  })

  it('moves by months and days across a year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    // The clocks change on 2026-11-01 in Miami; a calendar day is not an amount of hours.
    expect(shiftDay('2026-10-31', 2)).toBe('2026-11-02')
  })
})
