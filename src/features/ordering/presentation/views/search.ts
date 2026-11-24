import type { Category, Product } from '../../model'

export interface CategoryGroup {
  category: Category
  products: Product[]
}

/**
 * Products under their categories, categories in the order the business lists them.
 * Without a language, products keep the business's order (the usual list a chef learns);
 * with one, they run A to Z by their name in that language (the full list).
 */
export function groupByCategory(
  products: readonly Product[],
  categories: readonly Category[],
  alphabeticalIn?: 'en' | 'es',
): CategoryGroup[] {
  const collator = alphabeticalIn ? new Intl.Collator(alphabeticalIn, { sensitivity: 'base', numeric: true }) : undefined
  return categories
    .map((category) => {
      const inCategory = products.filter((product) => product.categoryId === category.id)
      if (collator && alphabeticalIn) {
        inCategory.sort((a, b) => collator.compare(a.name[alphabeticalIn], b.name[alphabeticalIn]))
      }
      return { category, products: inCategory }
    })
    .filter((group) => group.products.length > 0)
}
