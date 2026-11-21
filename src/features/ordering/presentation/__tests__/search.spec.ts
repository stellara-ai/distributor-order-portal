import { describe, expect, it } from 'vitest'

import type { Product } from '../../model'
import { matchesSearch } from '../search'

const onion: Product = {
  id: 'onion',
  name: { en: 'Yellow onions', es: 'Cebollas amarillas' },
  unit: { en: 'Bag · 50 lb', es: 'Saco · 50 lb' },
  categoryId: 'produce',
  unitPrice: 2790,
}

const banana: Product = {
  id: 'banana',
  name: { en: 'Bananas', es: 'Plátanos' },
  unit: { en: 'Case', es: 'Caja' },
  categoryId: 'produce',
  unitPrice: 2480,
}

describe('product search', () => {
  it('finds a product by its English or Spanish name, whatever the screen language', () => {
    expect(matchesSearch(onion, 'onion')).toBe(true)
    expect(matchesSearch(onion, 'cebolla')).toBe(true)
  })

  it('ignores capitals and accents in either direction', () => {
    expect(matchesSearch(banana, 'PLATANO')).toBe(true)
    expect(matchesSearch(onion, 'cebollás')).toBe(true)
  })

  it('needs every word typed, in any order', () => {
    expect(matchesSearch(onion, 'amarillas ceb')).toBe(true)
    expect(matchesSearch(onion, 'red onion')).toBe(false)
  })

  it('matches everything when nothing is typed', () => {
    expect(matchesSearch(onion, '   ')).toBe(true)
  })
})
