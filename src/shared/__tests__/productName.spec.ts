import { describe, expect, it } from 'vitest'

import { displayCase } from '../productName'

describe('a catalog name in normal capitals', () => {
  it('reads as words, keeping numbers, codes and units in capitals', () => {
    expect(displayCase('APPLE GRANNY SMITH X FNCY 113 CT')).toBe('Apple Granny Smith X Fncy 113\u00a0CT')
    expect(displayCase('APPLE RED FANCY 125CT')).toBe('Apple Red Fancy 125CT')
    expect(displayCase('2/1.5LB CASE')).toBe('2/1.5LB Case')
    expect(displayCase('40 LB CASE')).toBe('40\u00a0LB Case')
  })

  it('keeps a number with the unit after it, however the name is written', () => {
    expect(displayCase('Case · 24 ct')).toBe('Case · 24\u00a0ct')
    expect(displayCase('Saco · 50 lb')).toBe('Saco · 50\u00a0lb')
    expect(displayCase('Caja · 24 u')).toBe('Caja · 24\u00a0u')
    expect(displayCase('Case · 4 bags of 10 lb')).toBe('Case · 4 bags of 10\u00a0lb')
    expect(displayCase('12 inch tortillas')).toBe('12 inch tortillas')
  })

  it('capitalizes each part of a hyphenated or slashed word, and leaves small words small', () => {
    expect(displayCase('TORTILLAS FLOUR 12IN HEAT-PRESSED')).toBe('Tortillas Flour 12IN Heat-Pressed')
    expect(displayCase('SALT AND PEPPER')).toBe('Salt and Pepper')
    expect(displayCase('PECHUGA DE POLLO')).toBe('Pechuga de Pollo')
    expect(displayCase('DE LA CASA')).toBe('De la Casa')
  })

  it('keeps accented letters', () => {
    expect(displayCase('JALAPEÑO VERDE LIMÓN')).toBe('Jalapeño Verde Limón')
  })

  it('leaves a name the business wrote in mixed case, or without letters, as it is', () => {
    expect(displayCase('Whole milk')).toBe('Whole milk')
    expect(displayCase('iPhone CASE')).toBe('iPhone CASE')
    expect(displayCase('113')).toBe('113')
  })
})
