import { describe, expect, it } from 'vitest'

import { brandColors, contrast, nearStateColor, READABLE, readableGround, readableOnWhite, showsOnWhite, textOn } from '../contrast.ts'

describe('readable colors', () => {
  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
  })

  it('puts white on a dark fill and near-black on a light one', () => {
    expect(textOn('#5b4cd9')).toBe('#ffffff')
    expect(textOn('#ffd400')).toBe('#111111')
  })

  it('darkens a light brand color until its text reads on white, and keeps a dark one', () => {
    const yellow = readableOnWhite('#ffd400')
    expect(contrast(yellow, '#ffffff')).toBeGreaterThanOrEqual(READABLE)
    expect(readableOnWhite('#1a4d8f')).toBe('#1a4d8f')
  })

  it('says when the brand color needed help', () => {
    expect(brandColors('#ffd400', '#0b3d2e')).toMatchObject({ onPrimary: '#111111', primaryAdjusted: true, onBar: '#ffffff' })
    expect(brandColors('#1a4d8f', undefined)).toMatchObject({ onPrimary: '#ffffff', text: '#1a4d8f', primaryAdjusted: false })
    expect(brandColors(undefined, undefined)).toEqual({})
  })

  it('takes a background only when the page’s quietest text still reads on it', () => {
    expect(readableGround('#f5f5f7')).toBe(true)
    expect(readableGround('#fbf7ef')).toBe(true)
    expect(readableGround('#ffffff')).toBe(true)
    expect(readableGround('#cccccc')).toBe(false)
    expect(readableGround('#1d1d1f')).toBe(false)
    expect(readableGround('cream')).toBe(false)
  })

  it('marks tabs and links with the second color only where it shows on a light page', () => {
    expect(showsOnWhite('#0b6e4f')).toBe(true)
    expect(showsOnWhite('#ffffff')).toBe(false)
    expect(showsOnWhite('#f2efe6')).toBe(false)
    expect(brandColors('#7c3aed', '#0b6e4f')).toMatchObject({ onSecondary: '#ffffff', secondaryText: '#0b6e4f' })
    expect(brandColors('#7c3aed', '#ffffff')).not.toHaveProperty('secondaryText')
  })

  it('tells a red or amber, which could read as a problem or a wait, from other colors', () => {
    expect(nearStateColor('#b42318')).toBe(true)
    expect(nearStateColor('#d97706')).toBe(true)
    expect(nearStateColor('#0b6e4f')).toBe(false)
    expect(nearStateColor('#7c3aed')).toBe(false)
    expect(nearStateColor('#3b2a25')).toBe(false)
  })
})

