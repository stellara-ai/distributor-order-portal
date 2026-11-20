import { describe, expect, it } from 'vitest'

import { formatCents, lineAmount, parseMoney, parseQuantity, sumCents } from '../money.ts'

describe('parseMoney', () => {
  it('reads a decimal price as whole cents, with no floating-point drift', () => {
    expect(parseMoney('39.98')).toBe(3998)
    expect(parseMoney('20.63')).toBe(2063)
    expect(parseMoney('0.9')).toBe(90)
    expect(parseMoney('24')).toBe(2400)
    expect(parseMoney('1,334.56')).toBe(133456)
  })

  it('reads a negative amount', () => {
    expect(parseMoney('-12.50')).toBe(-1250)
  })

  it('refuses anything that is not a price with at most two decimals', () => {
    for (const bad of ['', 'abc', '1.234', '1..2', '12.', '.5', ' ']) {
      expect(() => parseMoney(bad)).toThrow(RangeError)
    }
  })
})

describe('parseQuantity', () => {
  it('reads whole and fractional quantities as thousandths', () => {
    expect(parseQuantity('3')).toBe(3000)
    expect(parseQuantity('0.5')).toBe(500)
    expect(parseQuantity('12.375')).toBe(12375)
  })

  it('refuses negative, zero-length or over-precise quantities', () => {
    for (const bad of ['-1', '', '1.2345', 'two']) {
      expect(() => parseQuantity(bad)).toThrow(RangeError)
    }
  })
})

describe('lineAmount', () => {
  it('multiplies a unit price by a whole quantity', () => {
    expect(lineAmount(3998, parseQuantity('2'))).toBe(7996)
    expect(lineAmount(180, parseQuantity('45'))).toBe(8100)
  })

  it('prices a half case', () => {
    expect(lineAmount(2700, parseQuantity('0.5'))).toBe(1350)
  })

  it('rounds a weighed line to the nearest cent, halves up', () => {
    // 12.375 lb at $8.25 = $102.09375
    expect(lineAmount(825, parseQuantity('12.375'))).toBe(10209)
    // 0.5 at $0.99 = $0.495, which rounds up to $0.50
    expect(lineAmount(99, parseQuantity('0.5'))).toBe(50)
  })

  it('refuses a price or quantity that is not a whole number of its unit', () => {
    expect(() => lineAmount(39.98, 2000)).toThrow(RangeError)
    expect(() => lineAmount(3998, 0.5)).toThrow(RangeError)
  })
})

describe('sumCents', () => {
  it('adds amounts, and an empty list is zero', () => {
    expect(sumCents([4800, 4200, 3200, 4500, 4500, 2000, 5999])).toBe(29199)
    expect(sumCents([])).toBe(0)
  })
})

describe('formatCents', () => {
  it('shows dollars in English and in Spanish', () => {
    expect(formatCents(133456, 'en')).toBe('$1,334.56')
    expect(formatCents(90, 'en')).toBe('$0.90')
    expect(formatCents(133456, 'es')).toContain('1334,56')
  })
})
