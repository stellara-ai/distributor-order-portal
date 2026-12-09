import { describe, expect, it } from 'vitest'

import { hasPack, noPack, packText, readPack } from '../packs.ts'

describe('a pack in words', () => {
  it.each([
    [{ sellUnit: 'case', count: 6, size: 3, sizeUnit: 'lb' }, 'Case · 6 × 3 lb', 'Caja · 6 × 3 lb'],
    [{ sellUnit: 'case', count: null, size: 50, sizeUnit: 'lb' }, 'Case · 50 lb', 'Caja · 50 lb'],
    [{ sellUnit: 'case', count: 200, size: null, sizeUnit: null }, 'Case · 200 ct', 'Caja · 200 u.'],
    [{ sellUnit: 'flat', count: 12, size: 6, sizeUnit: 'oz' }, 'Flat · 12 × 6 oz', 'Bandeja · 12 × 6 oz'],
    [{ sellUnit: 'case', count: 2, size: 1.5, sizeUnit: 'lb' }, 'Case · 2 × 1.5 lb', 'Caja · 2 × 1.5 lb'],
    [{ sellUnit: 'each', count: null, size: null, sizeUnit: null }, 'Each', 'Unidad'],
    [{ sellUnit: null, count: null, size: 5, sizeUnit: 'lb' }, '5 lb', '5 lb'],
  ] as const)('%j', (pack, en, es) => {
    expect(packText(pack, 'en')).toBe(en)
    expect(packText(pack, 'es')).toBe(es)
  })

  it('knows when nothing is known', () => {
    expect(hasPack(noPack)).toBe(false)
    expect(packText(noPack, 'en')).toBe('')
  })
})

describe('reading a catalog’s own text', () => {
  it.each([
    ['ONION YELLOW MEDIUM', '50 LB CASE', { sellUnit: 'case', count: null, size: 50, sizeUnit: 'lb' }, 'ONION YELLOW MEDIUM'],
    ['BERRY STRAWBERRY DRISCOLL', '8/1 LB FLAT', { sellUnit: 'flat', count: 8, size: 1, sizeUnit: 'lb' }, 'BERRY STRAWBERRY DRISCOLL'],
    ['ARUGULA BABY', '2/1.5LB CASE', { sellUnit: 'case', count: 2, size: 1.5, sizeUnit: 'lb' }, 'ARUGULA BABY'],
    ['LIME 200 CT', '200 CT CASE', { sellUnit: 'case', count: 200, size: null, sizeUnit: null }, 'LIME'],
    ['BERRY BLUEBERRY 3/18OZ', '3/18OZ CASE', { sellUnit: 'case', count: 3, size: 18, sizeUnit: 'oz' }, 'BERRY BLUEBERRY'],
    ['APPLE RED FANCY 125CT', '40 LB CASE', { sellUnit: 'case', count: null, size: 40, sizeUnit: 'lb' }, 'APPLE RED FANCY 125CT'],
    ['SALSA PICO DE GALLO', '2/5# CASE', { sellUnit: 'case', count: 2, size: 5, sizeUnit: 'lb' }, 'SALSA PICO DE GALLO'],
    ['LETTUCE ICEBERG', '12 HEAD', { sellUnit: null, count: 12, size: null, sizeUnit: null }, 'LETTUCE ICEBERG'],
    ['TOMATO GRAPE', 'LB', { sellUnit: 'pound', count: null, size: null, sizeUnit: null }, 'TOMATO GRAPE'],
    ['PLATANO MADURO', '1 UNIT', { sellUnit: 'each', count: null, size: null, sizeUnit: null }, 'PLATANO MADURO'],
    ['JALAPEÑO PEPPER', '5 LBS', { sellUnit: null, count: null, size: 5, sizeUnit: 'lb' }, 'JALAPEÑO PEPPER'],
    ['SHALOTA PEELED', 'CJ', { sellUnit: 'case', count: null, size: null, sizeUnit: null }, 'SHALOTA PEELED'],
  ] as const)('%s, %s', (name, unit, pack, kept) => {
    expect(readPack(name, unit)).toMatchObject({ pack, name: kept })
  })

  it('takes a pack read from the name out of it', () => {
    expect(readPack('BROCCOLI FLORETTES 6/3 LB', '')).toEqual({ pack: { sellUnit: null, count: 6, size: 3, sizeUnit: 'lb' }, name: 'BROCCOLI FLORETTES', from: 'name' })
    expect(readPack('CAULIFLOWER FLORET 2/6 LB CS', '')).toEqual({ pack: { sellUnit: 'case', count: 2, size: 6, sizeUnit: 'lb' }, name: 'CAULIFLOWER FLORET', from: 'name' })
    expect(readPack('HERB CILANTRO 30 CT', '')).toMatchObject({ pack: { count: 30 }, name: 'HERB CILANTRO' })
  })

  it('reads a selling word closing a name', () => {
    expect(readPack('LIQUID EGGS CJ', '')).toEqual({ pack: { sellUnit: 'case', count: null, size: null, sizeUnit: null }, name: 'LIQUID EGGS', from: 'name' })
  })

  it('guesses nothing', () => {
    // A weight range, and a size with a leading zero.
    expect(readPack('CALABAZA', '35/40 LBS')).toEqual({ name: 'CALABAZA' })
    expect(readPack('CUP PORTION', '50/05 PT')).toEqual({ name: 'CUP PORTION' })
    expect(readPack('MEDIANOCHE BREAD 1/12', '')).toEqual({ name: 'MEDIANOCHE BREAD 1/12' })
    expect(readPack('GALLETA CUBANA', '')).toEqual({ name: 'GALLETA CUBANA' })
    expect(readPack('MELON WATERMELON SEEDLESS 4 5CT', 'CASE CASE')).toEqual({ pack: { sellUnit: 'case', count: null, size: null, sizeUnit: null }, name: 'MELON WATERMELON SEEDLESS 4 5CT' })
  })
})
