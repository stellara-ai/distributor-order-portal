import { describe, expect, it } from 'vitest'

import type { Product } from '../../../model'
import { matchesSearch } from '@/shared/productSearch'

import { groupByCategory } from '../search'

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

describe('grouping by category', () => {
  const categories = [
    { id: 'produce', name: { en: 'Produce', es: 'Frutas y verduras' } },
    { id: 'dairy', name: { en: 'Dairy', es: 'Lácteos' } },
    { id: 'meat', name: { en: 'Meat', es: 'Carnes' } },
  ]
  function item(id: string, categoryId: string, en: string, es: string): Product {
    return { id, name: { en, es }, unit: { en: 'Each', es: 'Unidad' }, categoryId, unitPrice: 100 }
  }
  // In the order the business lists them.
  const products = [
    item('onion', 'produce', 'Yellow onions', 'Cebollas amarillas'),
    item('milk', 'dairy', 'Whole milk', 'Leche entera'),
    item('avocado', 'produce', 'avocados', 'Aguacates'),
    item('lime', 'produce', 'Limes', 'Limones'),
    item('eggs', 'dairy', 'Eggs', 'Huevos'),
  ]
  const ids = (groups: ReturnType<typeof groupByCategory>) =>
    groups.map((group) => [group.category.id, group.products.map((product) => product.id)])

  it('keeps the business order when no language is given, as on the usual list', () => {
    expect(ids(groupByCategory(products, categories))).toEqual([
      ['produce', ['onion', 'avocado', 'lime']],
      ['dairy', ['milk', 'eggs']],
    ])
  })

  it('sorts A to Z within each category by the name in the screen language', () => {
    expect(ids(groupByCategory(products, categories, 'en'))).toEqual([
      ['produce', ['avocado', 'lime', 'onion']],
      ['dairy', ['eggs', 'milk']],
    ])
    expect(ids(groupByCategory(products, categories, 'es'))).toEqual([
      ['produce', ['avocado', 'onion', 'lime']],
      ['dairy', ['eggs', 'milk']],
    ])
  })

  it('leaves out categories with no products', () => {
    expect(ids(groupByCategory(products, categories)).map(([id]) => id)).not.toContain('meat')
  })
})
