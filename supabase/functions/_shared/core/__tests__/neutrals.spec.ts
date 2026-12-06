import { describe, expect, it } from 'vitest'

import { contrast } from '../contrast.ts'
import { familyHue, fromOklch, leanOf, type NeutralRole, tintedNeutrals, toOklch } from '../neutrals.ts'

// A look's greys, as a look's token files give them (the base look's, `src/shared/looks/base`).
const LIGHT: Record<string, string> = { ink: '#1d1d1f', muted: '#68686d', faint: '#68686d', line: '#e8e8ed', edge: '#86868b', off: '#d2d2d7', 'line-strong': '#d2d2d7', ground: '#f5f5f7', well: '#eeeef1', tap: '#d2d2d7', chosen: '#ffffff', 'card-line': '#e4e4e9', track: '#e8e8ed', thumb: '#ffffff', key: '#e8e8ed', pill: '#e8e8ed' }
const DARK: Record<string, string> = { ink: '#f5f5f7', muted: '#a1a1a6', faint: '#a1a1a6', line: '#333336', edge: '#86868b', off: '#424245', 'line-strong': '#424245', ground: '#000000', well: '#161617', tap: '#424245', chosen: '#1d1d1f', 'card-line': '#333336', track: '#161617', thumb: '#333336', key: '#333336', pill: '#333336' }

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

describe('which way a business’s greys lean', () => {
  it('pairs a main color with its grey family, as Radix does', () => {
    const family = (hex: string) => familyHue(toOklch(hex).h)
    expect(family('#00bbff')).toBe(255) // cyan: slate
    expect(family('#2563eb')).toBe(255) // blue: slate
    expect(family('#0f7b3f')).toBe(160) // green: sage
    expect(family('#84cc16')).toBe(120) // lime: olive
    expect(family('#f97316')).toBe(80) // orange: sand
    expect(family('#521f12')).toBe(80) // brown: sand
    expect(family('#7c3aed')).toBe(305) // violet: mauve
    expect(family('#dc2626')).toBe(305) // red: mauve
  })

  it('follows the tone the business chose', () => {
    expect(leanOf('plain', '#00bbff', undefined)).toBeUndefined()
    expect(leanOf('warm', '#00bbff', undefined)?.hue).toBe(80)
    expect(leanOf('cool', '#521f12', '#f6f1e5')?.hue).toBe(255)
  })

  it('leans toward the hue of the color the business picked, whatever the main color, until that color is a grey', () => {
    const teal = leanOf('custom', '#dc2626', '#f6f1e5', '#0d9488')
    expect(teal?.hue).toBeCloseTo(toOklch('#0d9488').h, 5)
    expect(leanOf('custom', '#dc2626', undefined, '#777777')).toBeUndefined()
    expect(leanOf('custom', '#dc2626', undefined)).toBeUndefined()
  })

  it('keeps a picked hue as subtle as the others, and the text readable', () => {
    const greys = tintedNeutrals(leanOf('custom', undefined, undefined, '#ff00aa'), 'light', LIGHT)
    for (const role of ['well', 'line', 'track'] as NeutralRole[]) expect(toOklch(greys[role] ?? '').c).toBeLessThan(0.012)
    expect(contrast(greys.ink ?? '', LIGHT.ground ?? '')).toBeGreaterThanOrEqual(4.5)
  })

  it('in auto, takes a colored page’s own hue, else the main color’s family, else none', () => {
    const page = leanOf('auto', '#521f12', '#f6f1e5')
    expect(page?.hue).toBeCloseTo(toOklch('#f6f1e5').h, 5)
    expect(page?.most).toBeLessThan(0.011)
    expect(leanOf('auto', '#00bbff', '#ffffff')?.hue).toBe(255)
    expect(leanOf('auto', '#555555', undefined)).toBeUndefined()
    expect(leanOf('auto', undefined, undefined)).toBeUndefined()
  })
})

describe('the greys of a business', () => {
  it('stay the look’s greys with no lean and no page of its own', () => {
    expect(tintedNeutrals(undefined, 'light', LIGHT)).toEqual({})
    expect(tintedNeutrals(undefined, 'dark', DARK)).toEqual({})
  })

  it('lean subtly: each keeps its lightness and takes only a little chroma', () => {
    const greys = tintedNeutrals({ hue: 255, most: 1 }, 'light', LIGHT)
    const well = toOklch(greys.well as string)
    expect(Math.abs(well.l - toOklch('#eeeef1').l)).toBeLessThan(0.005)
    expect(well.c).toBeGreaterThan(0.006)
    expect(well.c).toBeLessThan(0.013)
    expect(Math.abs(well.h - 255)).toBeLessThan(8)
    expect(toOklch(greys.ink as string).c).toBeLessThan(0.008)
  })

  it('keep white cards and the black page of dark appearance pure', () => {
    expect(tintedNeutrals({ hue: 80, most: 1 }, 'light', LIGHT).chosen).toBeUndefined()
    expect(tintedNeutrals({ hue: 80, most: 1 }, 'dark', DARK).ground).toBeUndefined()
  })

  it('move with a page the business colored, keeping the step between page and surfaces, plain or tinted', () => {
    const cream = '#f6f1e5'
    for (const lean of [undefined, { hue: 80, most: 1 }]) {
      const greys = tintedNeutrals(lean, 'light', LIGHT, cream)
      expect(greys.ground).toBeUndefined()
      const step = toOklch(cream).l - toOklch(greys.well as string).l
      expect(step).toBeCloseTo(toOklch('#f5f5f7').l - toOklch('#eeeef1').l, 2)
    }
  })

  // The same promises `src/app/__tests__/stylesheet.spec.ts` checks for the look's greys, for any brand.
  const brands: [string, string | undefined, string | undefined][] = [
    ['a cream page', '#521f12', '#f6f1e5'],
    ['a deep beige page', '#521f12', '#e9dfc9'],
    ['a white page and a cyan brand', '#00bbff', '#ffffff'],
    ['a violet brand', '#7c3aed', undefined],
    ['a red brand', '#d91c1c', undefined],
    ['a green brand', '#0f7b3f', undefined],
  ]
  it.each(brands)('keep text readable and controls visible on %s, in every tone, light and dark', (_, primary, page) => {
    for (const tone of ['auto', 'plain', 'warm', 'cool'] as const) {
      for (const appearance of ['light', 'dark'] as const) {
        const base = appearance === 'light' ? LIGHT : DARK
        const greys = tintedNeutrals(leanOf(tone, primary, page), appearance, base, page)
        const color = (role: NeutralRole) => greys[role] ?? (role === 'ground' && appearance === 'light' && page ? page : (base[role] as string))
        expect(contrast(color('muted'), color('ground'))).toBeGreaterThanOrEqual(4.5)
        expect(contrast(color('edge'), color('ground'))).toBeGreaterThanOrEqual(3)
        expect(contrast(color('ink'), color('tap'))).toBeGreaterThanOrEqual(7)
        expect(contrast(color('tap'), color('ground'))).toBeGreaterThanOrEqual(1.2)
        expect(contrast(color('key'), color('ground'))).toBeGreaterThanOrEqual(1.12)
      }
    }
  })
})
