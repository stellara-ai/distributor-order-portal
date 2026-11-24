import type { LocalizedText } from './orderTypes'

/** Lower case with accents removed, so "platano" finds "Plátanos". */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** True when every word typed appears in the product's English or Spanish name. */
export function matchesSearch(product: { name: LocalizedText }, query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  const haystack = foldText(`${product.name.en} ${product.name.es}`)
  return words.every((word) => haystack.includes(word))
}

