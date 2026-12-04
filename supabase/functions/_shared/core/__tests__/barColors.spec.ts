import { describe, expect, it } from 'vitest'

import { BASE_PRIMARY, barFills } from '../barColors.ts'

describe("a business's bars", () => {
  it('keep the page’s own color until the business colors them', () => {
    expect(barFills(undefined)).toEqual({})
    expect(barFills({ primary: '#2563eb' })).toEqual({})
    expect(barFills({ barStyle: 'neutral', barColor: '#2563eb', bottomBar: 'same' })).toEqual({})
  })

  it('take the main color, or Stellara’s where the business set none', () => {
    expect(barFills({ barStyle: 'main', primary: '#2563EB' })).toEqual({ top: '#2563eb' })
    expect(barFills({ barStyle: 'main' })).toEqual({ top: BASE_PRIMARY })
  })

  it('take a color of the business’s own, only a six-digit one', () => {
    expect(barFills({ barStyle: 'custom', barColor: '#b91c1c' })).toEqual({ top: '#b91c1c' })
    expect(barFills({ barStyle: 'custom', barColor: 'red' })).toEqual({})
  })

  it('leave the bottom toolbar neutral unless it is to match the top', () => {
    expect(barFills({ barStyle: 'custom', barColor: '#b91c1c', bottomBar: 'neutral' })).toEqual({ top: '#b91c1c' })
    expect(barFills({ barStyle: 'custom', barColor: '#b91c1c', bottomBar: 'same' })).toEqual({ top: '#b91c1c', bottom: '#b91c1c' })
  })
})
