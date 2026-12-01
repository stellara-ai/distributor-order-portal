import { describe, expect, it } from 'vitest'

import { closeMatches, matchesWordStart } from '../productSearch'

const product = (en: string, es: string) => ({ name: { en, es } })
const romaine = product('Romaine hearts', 'Corazones de lechuga romana')
const onions = product('Yellow onions', 'Cebollas amarillas')
const milk = product('Whole milk', 'Leche entera')
const rolls = product('Dinner rolls', 'Panecillos')
const rice = product('Long grain rice', 'Arroz de grano largo')
const mozzarella = product('Shredded mozzarella', 'Mozzarella rallada')
const list = [romaine, onions, milk, rolls, rice, mozzarella]

describe('a search with a wrong letter', () => {
  it('finds what was meant: a letter missing, changed, added or two swapped', () => {
    expect(closeMatches(list, 'lechga')).toEqual([romaine])
    expect(closeMatches(list, 'sebolla')).toEqual([onions])
    expect(closeMatches(list, 'milkk')).toEqual([milk])
    expect(closeMatches(list, 'lehce')).toEqual([milk])
    expect(closeMatches(list, 'mozarela')).toEqual([mozzarella])
  })

  it('finds it while the word is still being typed, and whatever the accents', () => {
    expect(closeMatches(list, 'mozare')).toEqual([mozzarella])
    expect(closeMatches(list, 'lechúga')).toEqual([romaine])
  })

  it('needs every word to be near one of the name', () => {
    expect(closeMatches(list, 'lechga romna')).toEqual([romaine])
    expect(closeMatches(list, 'lechga congelada')).toEqual([])
  })

  it('does not guess from three letters or fewer, nor at something else', () => {
    expect(closeMatches(list, 'mlk')).toEqual([])
    expect(closeMatches(list, 'detergente')).toEqual([])
    expect(closeMatches(list, '   ')).toEqual([])
  })

  it('puts the nearest first, and offers three at most', () => {
    const many = [product('Papaya', 'Papaya'), product('Potatoes', 'Papas'), ...Array.from({ length: 6 }, (_, index) => product(`Pepper ${index}`, `Pimienta ${index}`))]
    expect(closeMatches(many, 'papaia')[0]).toEqual(many[0])
    expect(closeMatches(many, 'pimenta')).toHaveLength(3)
  })
})

describe('a search that matched only inside a word', () => {
  const romaine = product('Romaine hearts', 'Corazones de lechuga romana')
  it('tells a word start from a match inside a word', () => {
    expect(matchesWordStart(romaine, 'rom')).toBe(true)
    expect(matchesWordStart(romaine, 'lechuga rom')).toBe(true)
    expect(matchesWordStart(romaine, 'mana')).toBe(false)
  })
})
