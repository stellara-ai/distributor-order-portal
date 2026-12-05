import { describe, expect, it } from 'vitest'

import { toOklch } from '@core/neutrals'

import { barMark, brandVariables, businessBadge, neutralVariables, pageWordmark } from '../brand'

describe("a business's brand on screen", () => {
  it('passes every color the business saved to the stylesheet, which adapts them to each appearance', () => {
    expect(
      brandVariables({
        primary: '#527A38',
        onPrimary: '#FFFFFF',
        barStyle: 'custom',
        barColor: '#F1F0E5',
        onBar: '#521F12',
        barDark: '#521F12',
        onBarDark: '#F1F0E5',
      }),
    ).toEqual({
      '--business-primary': '#527a38',
      '--business-on-primary': '#ffffff',
      '--business-bar': '#f1f0e5',
      '--business-on-bar': '#521f12',
      '--business-bar-dark': '#521f12',
      '--business-on-bar-dark': '#f1f0e5',
    })
  })

  it('leaves out colors the business did not set, so the defaults apply', () => {
    expect(brandVariables({ primary: '#527a38', onPrimary: '#ffffff' })).toEqual({
      '--business-primary': '#527a38',
      '--business-on-primary': '#ffffff',
    })
  })

  it('keeps the Stellara default for any color that is not a six-digit hex code', () => {
    expect(brandVariables({ primary: 'red', onPrimary: '#fff', bar: 'url(x)', onBar: '#12345g' })).toEqual({})
  })

  it('changes nothing when the business has no brand yet', () => {
    expect(brandVariables(undefined)).toEqual({})
  })

  it('picks readable text on the brand color and the bar, and a darker shade of a light brand color for text', () => {
    const yellow = brandVariables({ primary: '#FFD400', barStyle: 'custom', barColor: '#0B3D2E' })
    expect(yellow['--business-on-primary']).toBe('#111111')
    expect(yellow['--business-on-bar']).toBe('#ffffff')
    expect(yellow['--business-text']).toBeDefined()
    expect(brandVariables({ primary: '#1a4d8f' })['--business-text']).toBeUndefined()
    expect(brandVariables({ primary: '#ffd400', onPrimary: '#000000' })['--business-on-primary']).toBe('#000000')
  })

  it('keeps the bars the page’s own color until the business colors them, with its main color or one of its own', () => {
    expect(brandVariables({ primary: '#1a4d8f', bar: '#0b6e4f' })['--business-bar']).toBeUndefined()
    expect(brandVariables({ primary: '#1a4d8f', barStyle: 'main' })).toMatchObject({ '--business-bar': '#1a4d8f', '--business-on-bar': '#ffffff' })
    expect(brandVariables({ barStyle: 'custom', barColor: '#fde047' })).toMatchObject({ '--business-bar': '#fde047', '--business-on-bar': '#111111' })
  })

  it('leaves the bottom toolbar the page’s own color unless it is to match the top bar', () => {
    expect(brandVariables({ barStyle: 'custom', barColor: '#2563eb' })['--business-bottom-bar']).toBeUndefined()
    expect(brandVariables({ barStyle: 'custom', barColor: '#2563eb', bottomBar: 'same' })).toMatchObject({ '--business-bottom-bar': '#2563eb', '--business-on-bottom-bar': '#ffffff' })
  })

  it('shows Cancel and Void in red on a bar red shows on, and in the bar’s own text color on one it does not', () => {
    const red = brandVariables({ barStyle: 'custom', barColor: '#c0262d', bottomBar: 'same' })
    expect(red).toMatchObject({ '--business-red-on-bar': '#ffffff', '--business-red-on-bottom-bar': '#ffffff' })
    const light = brandVariables({ barStyle: 'custom', barColor: '#f4f4f5', bottomBar: 'same' })
    expect([light['--business-red-on-bar'], light['--business-red-on-bottom-bar']]).toEqual([undefined, undefined])
  })

  it('makes the bar’s color the second color, for tabs and links, where it shows on a light page', () => {
    expect(brandVariables({ bar: '#0b6e4f' })).toMatchObject({ '--business-secondary': '#0b6e4f', '--business-on-secondary': '#ffffff', '--business-secondary-text': '#0b6e4f' })
    expect(brandVariables({ bar: '#ffffff' })['--business-secondary']).toBeUndefined()
  })

  it('sets the page’s background only when its text still reads on it', () => {
    expect(brandVariables({ background: '#FBF7EF' })['--business-ground']).toBe('#fbf7ef')
    expect(brandVariables({ background: '#333333' })['--business-ground']).toBeUndefined()
  })
})

describe('counts on the bar’s buttons', () => {
  const ring = (brand: Parameters<typeof brandVariables>[0]) => brandVariables(brand)['--business-bar-badge-ring']

  it('are ringed in the bar’s text color where the bar would hide their red or the brand color', () => {
    expect(ring({ barStyle: 'custom', barColor: '#b91c1c' })).toBe('#ffffff')
    expect(ring({ primary: '#2563eb', barStyle: 'main' })).toBe('#ffffff')
    expect(ring({ primary: '#facc15', barStyle: 'custom', barColor: '#fde047' })).toBe('#111111')
  })

  it('stand on their own on a bar they show against', () => {
    expect(ring({ barStyle: 'custom', barColor: '#f4f4f6' })).toBeUndefined()
    expect(ring({ primary: '#7c3aed', barStyle: 'custom', barColor: '#ffffff' })).toBeUndefined()
    expect(ring({ bar: '#b91c1c' })).toBeUndefined()
    expect(ring({})).toBeUndefined()
  })
})

describe('the business in the top bar', () => {
  const mark = { icon: 'icon.png', wordmark: 'light.png', wordmarkDark: 'dark.png' }

  it('takes the wordmark made for the bar’s color, a dark bar in light mode included', () => {
    expect(barMark({ mark }, 'light')).toEqual({ icon: 'icon.png', wordmark: 'light.png' })
    expect(barMark({ mark }, 'dark')).toEqual({ icon: 'icon.png', wordmark: 'dark.png' })
    expect(barMark({ mark, barStyle: 'custom', barColor: '#0b3d2e' }, 'light')).toEqual({ icon: 'icon.png', wordmark: 'dark.png' })
    expect(barMark({ mark, bar: '#0b3d2e' }, 'light')).toEqual({ icon: 'icon.png', wordmark: 'light.png' })
    expect(barMark({ mark, barStyle: 'custom', barColor: '#0b3d2e', barDark: '#f2efe6' }, 'dark')).toEqual({ icon: 'icon.png', wordmark: 'light.png' })
  })

  it('keeps the name where the business has not uploaded the image the bar needs', () => {
    expect(barMark({ mark: { icon: 'icon.png', wordmark: 'light.png' } }, 'dark')).toEqual({ icon: 'icon.png' })
    expect(barMark({ name: 'Mercado' }, 'light')).toEqual({})
    expect(barMark(undefined, 'light')).toEqual({})
  })
})

describe('the business at the top of the person’s menu', () => {
  it('shows its name and app icon, once the name is known', () => {
    expect(businessBadge({ name: 'Mercado', mark: { icon: 'icon.png', wordmark: 'light.png' } })).toEqual({ name: 'Mercado', icon: 'icon.png' })
    expect(businessBadge({ name: 'Mercado' })).toEqual({ name: 'Mercado' })
    expect(businessBadge({ primary: '#1a4d8f' })).toBeUndefined()
  })
})

describe('the business on the sign-in page', () => {
  it('takes the wordmark made for the page’s appearance', () => {
    const brand = { name: 'Mercado', mark: { wordmark: 'light.png', wordmarkDark: 'dark.png' } }
    expect(pageWordmark(brand, 'light')).toBe('light.png')
    expect(pageWordmark(brand, 'contrast')).toBe('light.png')
    expect(pageWordmark(brand, 'dark')).toBe('dark.png')
    expect(pageWordmark({ name: 'Mercado', mark: { wordmark: 'light.png' } }, 'dark')).toBeUndefined()
  })
})


describe("a business's greys", () => {
  it('lean toward the page color the business set, when it has a color, in light and dark appearance', () => {
    const greys = neutralVariables({ primary: '#521f12', background: '#f6f1e5' })
    expect(greys['--business-grey-well']).toMatch(/^#[0-9a-f]{6}$/)
    expect(greys['--business-grey-well-dark']).toMatch(/^#[0-9a-f]{6}$/)
    // The business's page is the page; the greys do not set another.
    expect(greys['--business-grey-ground']).toBeUndefined()
    expect(toOklch(greys['--business-grey-well'] as string).h).toBeCloseTo(toOklch('#f6f1e5').h, -1)
  })

  it('lean toward the main color when the page is plain', () => {
    const greys = neutralVariables({ primary: '#7c3aed', background: '#f5f5f5' })
    expect(toOklch(greys['--business-grey-well'] as string).h).toBeCloseTo(toOklch('#7c3aed').h, -1)
  })

  it('stay the defaults without a brand color', () => {
    expect(neutralVariables(undefined)).toEqual({})
    expect(neutralVariables({ name: 'Mercado' })).toEqual({})
  })
})
