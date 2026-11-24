import { describe, expect, it } from 'vitest'

import { clock, deliveryDay, momentDay } from '../dates'

const en = 'en-US'
const es = 'es-US'

describe('a delivery day', () => {
  it('is written in words with its weekday, the way each language orders them', () => {
    expect(deliveryDay('2026-11-26', en, 2026)).toBe('Thu Nov 26')
    expect(deliveryDay('2026-11-26', es, 2026)).toBe('jue 26 nov')
  })

  it('has its year only when it is another one', () => {
    expect(deliveryDay('2027-01-08', en, 2026)).toBe('Fri Jan 8, 2027')
    expect(deliveryDay('2027-01-08', es, 2026)).toBe('vie 8 ene 2027')
  })

  it('names every month in three letters', () => {
    for (let month = 1; month <= 12; month += 1) {
      const date = `2026-${String(month).padStart(2, '0')}-15`
      expect(deliveryDay(date, en, 2026)).toMatch(/^[A-Z][a-z]{2} [A-Z][a-z]{2} 15$/)
      expect(deliveryDay(date, es, 2026)).toMatch(/^[a-zéá]{3} 15 [a-z]{3}$/)
    }
  })
})

describe('when something happened', () => {
  const at = new Date(2026, 10, 23, 19, 8)

  it('has its day, and its year only when it is another one', () => {
    expect(momentDay(at, en, 2026)).toBe('Nov 23')
    expect(momentDay(at, es, 2026)).toBe('23 nov')
    expect(momentDay(at, en, 2027)).toBe('Nov 23, 2026')
    expect(momentDay(at, es, 2027)).toBe('23 nov 2026')
  })

  it('has a time whose parts stay together', () => {
    expect(clock(at, en)).toBe('7:08 PM')
    expect(clock(at, es)).toBe('7:08 p.m.')
    expect(clock(new Date('2026-01-01T00:30:00Z'), es, 'UTC')).toBe('12:30 a.m.')
  })
})
