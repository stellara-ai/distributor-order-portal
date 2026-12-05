import { describe, expect, it } from 'vitest'

import { brandColors, contrast, hardToRead, nearStateColor, onBrandColor, READABLE, readability, readableGround, readableOnWhite, showsOnWhite, textOn, textOnChosen } from '../contrast.ts'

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


describe('words and icons on a business’s color', () => {
  it('come out white on mid blues, oranges and greens, as people read them, and black on light colors', () => {
    expect(textOn('#2997ff')).toBe('#ffffff') // Apple's light blue: the old ratio said black
    expect(textOn('#0071e3')).toBe('#ffffff')
    expect(textOn('#ef6c2c')).toBe('#ffffff') // an orange tab
    expect(textOn('#ffd814')).toBe('#111111') // Amazon's yellow
    expect(textOn('#ff9900')).toBe('#111111') // Amazon's orange, as Amazon itself does
    expect(textOn('#481a54')).toBe('#ffffff')
  })

  it('follow the business’s choice when it made one', () => {
    expect(textOnChosen('#58cc02', 'white')).toBe('#ffffff')
    expect(textOnChosen('#0071e3', 'black')).toBe('#111111')
    expect(textOnChosen('#58cc02', 'auto')).toBe(textOn('#58cc02'))
    expect(textOnChosen('#58cc02', 'loud')).toBe(textOn('#58cc02'))
  })

  it('say when the choice is hard to read', () => {
    expect(hardToRead('#ffffff', '#ffd814')).toBe(true)
    expect(hardToRead('#ffffff', '#58cc02')).toBe(true) // just under, so choosing white there is saved with a note
    expect(hardToRead('#ffffff', '#0071e3')).toBe(false)
    expect(hardToRead('#111111', '#481a54')).toBe(true)
    expect(readability('#111111', '#ffffff')).toBeGreaterThan(100)
  })

  it('reach the preview, and an invoice’s headings', () => {
    expect(brandColors('#58cc02', '#2997ff', { primaryText: 'white', secondaryText: 'black' })).toMatchObject({ onPrimary: '#ffffff', onSecondary: '#111111' })
    expect(onBrandColor('#58cc02', 'white')).toBe('#ffffff')
    expect(onBrandColor('#ffd814', undefined)).toBe('#111111')
    expect(onBrandColor('red', 'white')).toBeUndefined()
  })
})
