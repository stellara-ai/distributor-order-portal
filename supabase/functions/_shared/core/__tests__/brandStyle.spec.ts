import { describe, expect, it } from 'vitest'

import { glassOf } from '../brandStyle.ts'

describe('glass', () => {
  it('is solid at 0', () => {
    expect(glassOf(0)).toEqual({ opacity: 1, blur: 0 })
  })

  it('lets more through, and blurs it more, as it grows', () => {
    const half = glassOf(50)
    const full = glassOf(100)
    expect(half.opacity).toBeLessThan(1)
    expect(full.opacity).toBeLessThan(half.opacity)
    expect(full.blur).toBeGreaterThan(half.blur)
  })

  it('never lets a panel go below 60% of its own color, nor blur past 20px', () => {
    for (const strength of [100, 150, 1e9]) {
      expect(glassOf(strength).opacity).toBeGreaterThanOrEqual(0.6)
      expect(glassOf(strength).blur).toBeLessThanOrEqual(20)
    }
  })

  it('holds a strength out of range to the range', () => {
    expect(glassOf(-20)).toEqual(glassOf(0))
    expect(glassOf(Number.NaN)).toEqual(glassOf(0))
  })
})
