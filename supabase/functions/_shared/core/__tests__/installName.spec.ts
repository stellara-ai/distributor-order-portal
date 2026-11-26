import { describe, expect, it } from 'vitest'

import { appShortName } from '../installName.ts'

describe('the name under the app icon', () => {
  it('is the one the business chose, at most twelve characters', () => {
    expect(appShortName('LAMO DISTRIBUTOR CORP', 'LAMO Orders')).toBe('LAMO Orders')
    expect(appShortName('LAMO DISTRIBUTOR CORP', 'A very long app name')).toBe('A very long ')
  })

  it('is the first word of the business name until one is chosen', () => {
    expect(appShortName('LAMO DISTRIBUTOR CORP')).toBe('LAMO')
    expect(appShortName('  Mercado  ', '  ')).toBe('Mercado')
    expect(appShortName('Supercalifragilistic Foods')).toBe('Supercalifra')
  })
})
