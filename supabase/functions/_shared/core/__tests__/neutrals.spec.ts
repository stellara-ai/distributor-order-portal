import { describe, expect, it } from 'vitest'

import { contrast } from '../contrast.ts'
import { DARK_GREYS, fromOklch, type NeutralRole, tintedNeutrals, toOklch } from '../neutrals.ts'

const LIGHT_DEFAULT_GROUND = '#f5f5f7'

describe('OKLCH', () => {
  it('turns a color there and back unchanged', () => {
    for (const hex of ['#000000', '#ffffff', '#e8e8ed', '#7c3aed', '#521f12', '#f6f1e5', '#0f7b3f']) expect(fromOklch(toOklch(hex))).toBe(hex)
  })

  it('finds a grey has no chroma, and a brand color has a hue', () => {
    expect(toOklch('#777777').c).toBeLessThan(0.0001)
    expect(toOklch('#f6f1e5').h).toBeGreaterThan(60)
    expect(toOklch('#f6f1e5').h).toBeLessThan(110)
  })
})

describe('the greys of a business', () => {
  it('stay the default greys when the business has no color', () => {
    expect(tintedNeutrals(undefined, 'light')).toEqual({})
    expect(tintedNeutrals('not a color', 'dark')).toEqual({})
  })

  it('lean toward the business’s hue, subtly: each keeps its lightness and takes only a little chroma', () => {
    const greys = tintedNeutrals('#7c3aed', 'light')
    const well = toOklch(greys.well as string)
    expect(Math.abs(well.l - toOklch('#eeeef1').l)).toBeLessThan(0.005)
    expect(well.c).toBeGreaterThan(0.006)
    expect(well.c).toBeLessThan(0.013)
    expect(Math.abs(well.h - toOklch('#7c3aed').h)).toBeLessThan(8)
    expect(toOklch(greys.ink as string).c).toBeLessThan(0.008)
  })

  it('stay nearly plain for a nearly grey brand', () => {
    expect(toOklch(tintedNeutrals('#77787a', 'light').well as string).c).toBeLessThan(0.004)
  })

  it('keep white cards and the black page of dark appearance pure', () => {
    expect(tintedNeutrals('#521f12', 'light').chosen).toBeUndefined()
    expect(tintedNeutrals('#521f12', 'dark').ground).toBeUndefined()
  })

  it('move with a page the business colored, keeping the step between page and surfaces', () => {
    const cream = '#f6f1e5'
    const greys = tintedNeutrals(cream, 'light', cream)
    expect(greys.ground).toBeUndefined()
    const step = toOklch(cream).l - toOklch(greys.well as string).l
    expect(step).toBeCloseTo(toOklch(LIGHT_DEFAULT_GROUND).l - toOklch('#eeeef1').l, 2)
  })

  // The same promises `src/app/__tests__/stylesheet.spec.ts` checks for the default greys, for any brand.
  const brands: [string, string, string | undefined][] = [
    ['a cream page', '#f6f1e5', '#f6f1e5'],
    ['a deep beige page', '#e9dfc9', '#e9dfc9'],
    ['a violet brand', '#7c3aed', undefined],
    ['a red brand', '#d91c1c', undefined],
    ['a green brand', '#0f7b3f', undefined],
  ]
  it.each(brands)('keep text readable and controls visible on %s, light and dark', (_, seed, page) => {
    for (const appearance of ['light', 'dark'] as const) {
      const greys = tintedNeutrals(seed, appearance, page)
      const color = (role: NeutralRole) => greys[role] ?? (appearance === 'dark' ? DARK_GREYS[role].hex : role === 'ground' ? (page ?? LIGHT_DEFAULT_GROUND) : '#ffffff')
      expect(contrast(color('muted'), color('ground'))).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color('edge'), color('ground'))).toBeGreaterThanOrEqual(3)
      expect(contrast(color('ink'), color('tap'))).toBeGreaterThanOrEqual(7)
      expect(contrast(color('tap'), color('ground'))).toBeGreaterThanOrEqual(1.2)
      expect(contrast(color('key'), color('ground'))).toBeGreaterThanOrEqual(1.12)
    }
  })
})
