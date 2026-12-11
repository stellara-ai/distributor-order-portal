import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { actionTintOf, CARD, cardSetting, cardShadow, cardShadowReach, glassSetting, LOOK_ELEVATION, SHADOW_ROOM, hardToRead, surfaceVariableNames, surfaceVariables } from '../surfaces.ts'

describe('glass', () => {
  it('leaves every panel to the look until the business sets some glass, and a solid one sets nothing', () => {
    expect(surfaceVariables({})).toEqual({})
    expect(surfaceVariables({ glass: { bars: { opacity: 100, blur: 0 } } })).toEqual({})
  })

  it('sets each surface apart, opacity and blur on their own', () => {
    const style = surfaceVariables({ glass: { bars: { opacity: 80, blur: 12 }, panels: { opacity: 92, blur: 0 } } })
    expect(style['--business-bars-opacity']).toBe('80%')
    expect(style['--business-bars-blur']).toBe('12px')
    expect(style['--business-panels-opacity']).toBe('92%')
    expect(style['--business-panels-blur']).toBe('0px')
    expect(style['--business-sheets-opacity']).toBeUndefined()
    expect(style['--business-modals-opacity']).toBeUndefined()
  })

  it('refuses glass clearer than two thirds, a blur past 20, or a surface it does not know', () => {
    expect(glassSetting.safeParse({ sheets: { opacity: 65, blur: 4 } }).success).toBe(false)
    expect(glassSetting.safeParse({ sheets: { opacity: 90, blur: 21 } }).success).toBe(false)
    expect(glassSetting.safeParse({ toolbar: { opacity: 90, blur: 4 } }).success).toBe(false)
    expect(surfaceVariables({ glass: { sheets: { opacity: 10, blur: 4 } } })).toEqual({})
  })

  it('says clear and sharp glass is hard to read, without refusing it', () => {
    expect(hardToRead({ opacity: 70, blur: 2 })).toBe(true)
    expect(hardToRead({ opacity: 70, blur: 12 })).toBe(false)
    expect(hardToRead({ opacity: 95, blur: 0 })).toBe(false)
    expect(glassSetting.safeParse({ modals: { opacity: 70, blur: 2 } }).success).toBe(true)
  })
})

describe('cards', () => {
  it('draws no border, a dashed one, or a thicker one', () => {
    expect(surfaceVariables({ card: { border: 'none', width: 3 } })).toEqual({ '--business-card-edge-width': '0px' })
    expect(surfaceVariables({ card: { border: 'dashed', width: 2 } })).toEqual({ '--business-card-edge-style': 'dashed', '--business-card-edge-width': '2px' })
    expect(surfaceVariables({ card: { border: 'solid', width: 1 } })).toEqual({})
  })

  it('grows its shadow with the elevation, spreads it, and drops it at 0 in light and dark', () => {
    expect(cardShadow(0, 4)).toBe('none')
    expect(cardShadow(80, 0)).not.toBe(cardShadow(20, 0))
    expect(cardShadow(40, -4)).toContain(' -4px #')
    const flat = surfaceVariables({ card: { elevation: 0 } })
    expect(flat['--business-card-shadow']).toBe('none')
    expect(flat['--business-card-shadow-dark']).toBe('none')
    const spread = surfaceVariables({ card: { spread: 6 } })
    expect(spread['--business-card-shadow']).toContain(' 6px #')
    expect(spread['--business-card-shadow-dark']).toBeUndefined()
  })

  it('refuses values out of range', () => {
    expect(cardSetting.safeParse({ width: 4 }).success).toBe(false)
    expect(cardSetting.safeParse({ elevation: 101 }).success).toBe(false)
    expect(cardSetting.safeParse({ spread: -9 }).success).toBe(false)
    expect(cardSetting.safeParse({ shadow: 'big' }).success).toBe(false)
  })
})

describe('fields and buttons', () => {
  it('keeps outlined fields as the look has them, fills or underlines the others', () => {
    expect(surfaceVariables({ fieldStyle: 'outlined' })).toEqual({})
    const filled = surfaceVariables({ fieldStyle: 'filled' })
    expect(filled['--business-field-fill']).toBe('var(--color-well)')
    // No line under it, but one there in clear, so a mistake can still turn it red; the look's corners all round.
    expect(filled['--business-field-line']).toBe('transparent')
    expect(filled['--business-field-edges']).toBeUndefined()
    expect(filled['--business-field-radius']).toBeUndefined()
    const underlined = surfaceVariables({ fieldStyle: 'underlined' })
    expect(underlined['--business-field-fill']).toBe('transparent')
    expect(underlined['--business-field-edges']).toBe('0 0 2px 0')
    expect(surfaceVariables({ fieldStyle: 'boxed' })).toEqual({})
  })

  it('keeps the look’s button shadow at Soft, drops it at Flat in light and dark, and lifts it at Lifted in light only', () => {
    expect(surfaceVariables({ buttonDepth: 'soft' })).toEqual({})
    expect(surfaceVariables({ buttonDepth: 'flat' })).toEqual({ '--business-button-shadow': 'none', '--business-button-shadow-dark': 'none' })
    const lifted = surfaceVariables({ buttonDepth: 'lifted' })
    expect(lifted['--business-button-shadow']).toContain('px')
    expect(lifted['--business-button-shadow-dark']).toBeUndefined()
  })

  it('rests the top bar on the screen at Soft, drops its shadow at Flat in light and dark, and lengthens it at Lifted', () => {
    expect(surfaceVariables({ topBarDepth: 'soft' })).toEqual({})
    expect(surfaceVariables({ topBarDepth: 'flat' })).toEqual({ '--business-top-bar-shadow': 'none', '--business-top-bar-shadow-dark': 'none' })
    expect(surfaceVariables({ topBarDepth: 'lifted' })['--business-top-bar-shadow']).toContain('px')
    expect(surfaceVariables({ topBarDepth: 'floating' })).toEqual({})
  })

  it('names every variable it may set, so a new set clears an old one', () => {
    const everything = surfaceVariables({
      glass: { bars: { opacity: 80, blur: 8 }, sheets: { opacity: 80, blur: 8 }, panels: { opacity: 80, blur: 8 }, modals: { opacity: 80, blur: 8 } },
      card: { border: 'dashed', width: 2, elevation: 0 },
      fieldStyle: 'filled',
      buttonDepth: 'flat',
      topBarDepth: 'lifted',
    })
    for (const name of Object.keys(everything)) expect(surfaceVariableNames).toContain(name)
  })
})

describe('room for the largest card shadow', () => {
  it('reaches as far as the highest elevation and spread a business may set', () => {
    expect(SHADOW_ROOM).toBe(cardShadowReach(CARD.elevation.most, CARD.spread.most))
    expect(SHADOW_ROOM).toBeGreaterThanOrEqual(cardShadowReach(LOOK_ELEVATION, CARD.spread.most))
  })

  it('is the room the stylesheet leaves after the last card', () => {
    const css = readFileSync(join(__dirname, '../../../../../src/assets/main.css'), 'utf8')
    expect(css).toContain(`--shadow-room: ${SHADOW_ROOM}px;`)
  })
})

describe('the top bar', () => {
  it('frosts as the business sets it, and is solid until then', () => {
    expect(surfaceVariables({ glass: { top: { opacity: 80, blur: 12 } } })).toEqual({ '--business-top-opacity': '80%', '--business-top-blur': '12px' })
    expect(surfaceVariables({ glass: { top: { opacity: 100, blur: 0 } } })).toEqual({})
  })

  it('stays flat until something scrolls under it only when the business asks', () => {
    expect(surfaceVariables({ topBarFlatAtRest: true })).toEqual({ '--business-top-bar-rest-shadow': 'none' })
    expect(surfaceVariables({ topBarFlatAtRest: false })).toEqual({})
    expect(surfaceVariables({ topBarFlatAtRest: 'yes' })).toEqual({})
  })
})

describe('the Action Center tint', () => {
  it('is Auto until a business picks Light or Dark, and Auto for anything unknown', () => {
    expect(actionTintOf(undefined)).toBe('auto')
    expect(actionTintOf({ actionsTint: 'dark' })).toBe('dark')
    expect(actionTintOf({ actionsTint: 'light' })).toBe('light')
    expect(actionTintOf({ actionsTint: 'grey' })).toBe('auto')
  })

  it('sets no stylesheet variable: the page carries it as an attribute', () => {
    expect(surfaceVariables({ actionsTint: 'dark' })).toEqual({})
  })
})

describe('the Action Center glass', () => {
  it('has glass of its own, apart from the sheets', () => {
    const style = surfaceVariables({ glass: { actions: { opacity: 80, blur: 16 } } })
    expect(style['--business-actions-opacity']).toBe('80%')
    expect(style['--business-sheets-opacity']).toBeUndefined()
  })
})

describe('picture cards, each its own look', () => {
  it('sets nothing until the business chooses, so the soft lift and medium corners stay', () => {
    const set = surfaceVariables({})
    expect(Object.keys(set).filter((name) => name.includes('-product-card-') || name.includes('-favorite-card-'))).toEqual([])
  })
  it('turns the favorite card flat, edgeless and square-ish without touching the product card or other cards', () => {
    const set = surfaceVariables({ favoriteCard: { border: 'none', elevation: 0, corners: 'small' } })
    expect(set['--business-favorite-card-edge-width']).toBe('0px')
    expect(set['--business-favorite-card-shadow-dark']).toBe('none')
    expect(set['--business-favorite-card-radius']).toBe('8px')
    expect(Object.keys(set).some((name) => name.includes('-product-card-') || name.startsWith('--business-card-'))).toBe(false)
  })
  it('draws a dashed product card edge at its width, lifted', () => {
    const set = surfaceVariables({ productCard: { border: 'dashed', width: 2, elevation: 60, corners: 'large' } })
    expect(set['--business-product-card-edge-style']).toBe('dashed')
    expect(set['--business-product-card-edge-width']).toBe('2px')
    expect(set['--business-product-card-shadow']).toBe(cardShadow(60, 0))
    expect(set['--business-product-card-radius']).toBe('24px')
  })
  it('ignores a value the schema refuses', () => {
    expect(surfaceVariables({ productCard: { corners: 'huge' } })['--business-product-card-radius']).toBeUndefined()
  })
  it('lists every variable it may set', () => {
    const set = surfaceVariables({ productCard: { border: 'dashed', width: 2, elevation: 0, corners: 'small' }, favoriteCard: { border: 'none', spread: 4 } })
    for (const name of Object.keys(set)) expect(surfaceVariableNames).toContain(name)
  })
})
