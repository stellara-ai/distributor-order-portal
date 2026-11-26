import { describe, expect, it } from 'vitest'

import { brandColours, contrast, READABLE, readableOnWhite, textOn } from '../contrast.ts'

describe('readable colours', () => {
  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
  })

  it('puts white on a dark fill and near-black on a light one', () => {
    expect(textOn('#5b4cd9')).toBe('#ffffff')
    expect(textOn('#ffd400')).toBe('#111111')
  })

  it('darkens a light brand colour until its text reads on white, and keeps a dark one', () => {
    const yellow = readableOnWhite('#ffd400')
    expect(contrast(yellow, '#ffffff')).toBeGreaterThanOrEqual(READABLE)
    expect(readableOnWhite('#1a4d8f')).toBe('#1a4d8f')
  })

  it('says when the brand colour needed help', () => {
    expect(brandColours('#ffd400', '#0b3d2e')).toMatchObject({ onPrimary: '#111111', primaryAdjusted: true, onBar: '#ffffff' })
    expect(brandColours('#1a4d8f', undefined)).toMatchObject({ onPrimary: '#ffffff', text: '#1a4d8f', primaryAdjusted: false })
    expect(brandColours(undefined, undefined)).toEqual({})
  })
})
