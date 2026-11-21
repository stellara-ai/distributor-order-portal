import type { Category, Product } from '../model'

/** Lower case with accents removed, so "platano" finds "Plátanos". */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** True when every word typed appears in the product's English or Spanish name. */
export function matchesSearch(product: Product, query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  const haystack = foldText(`${product.name.en} ${product.name.es}`)
  return words.every((word) => haystack.includes(word))
}

export interface CategoryGroup {
  category: Category
  products: Product[]
}

/** Products grouped under their categories, both in the order the business lists them. */
export function groupByCategory(products: readonly Product[], categories: readonly Category[]): CategoryGroup[] {
  return categories
    .map((category) => ({ category, products: products.filter((product) => product.categoryId === category.id) }))
    .filter((group) => group.products.length > 0)
}
