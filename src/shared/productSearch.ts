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

/** Whether every word typed starts a word of the name: "rom" starts Romaine; "mana" only sits inside "romana". */
export function matchesWordStart(product: { name: LocalizedText }, query: string): boolean {
  const typed = foldText(query).split(/\s+/).filter(Boolean)
  const words = foldText(`${product.name.en} ${product.name.es}`).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return typed.every((word) => words.some((candidate) => candidate.startsWith(word)))
}

/** How many letters may be wrong: none in a short word, where any other word is near. */
function allowedErrors(word: string): number {
  if (word.length <= 3) return 0
  return word.length <= 6 ? 1 : 2
}

/**
 * The fewest letters to add, drop, change or swap with the next one to turn what was typed
 * into the word, or into its beginning: people search while still typing.
 */
function errorsToward(typed: string, word: string): number {
  let beforeLast: number[] = []
  let last = Array.from({ length: word.length + 1 }, (_, column) => column)
  for (let row = 1; row <= typed.length; row++) {
    const current = [row]
    for (let column = 1; column <= word.length; column++) {
      const same = typed[row - 1] === word[column - 1]
      let errors = Math.min(
        (last[column] ?? Infinity) + 1,
        (current[column - 1] ?? Infinity) + 1,
        (last[column - 1] ?? Infinity) + (same ? 0 : 1),
      )
      if (row > 1 && column > 1 && typed[row - 1] === word[column - 2] && typed[row - 2] === word[column - 1]) {
        errors = Math.min(errors, (beforeLast[column - 2] ?? Infinity) + 1)
      }
      current.push(errors)
    }
    beforeLast = last
    last = current
  }
  return Math.min(...last)
}

/** Few enough to stay above a phone's keyboard with the way to ask the office under them. */
const CLOSE_MATCHES = 3

/**
 * For a search that found nothing: the products it may have meant, nearest first, where
 * every word typed is within a letter or two of a word of the English or Spanish name.
 */
export function closeMatches<P extends { name: LocalizedText }>(products: readonly P[], query: string): P[] {
  const typed = foldText(query).split(/\s+/).filter(Boolean)
  if (typed.length === 0) return []
  return products
    .map((product) => {
      const words = foldText(`${product.name.en} ${product.name.es}`).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
      const errors = typed.map((word) => {
        const fewest = Math.min(...words.map((candidate) => errorsToward(word, candidate)))
        return fewest <= allowedErrors(word) ? fewest : Infinity
      })
      return { product, errors: errors.reduce((sum, value) => sum + value, 0) }
    })
    .filter(({ errors }) => errors < Infinity)
    .sort((a, b) => a.errors - b.errors)
    .slice(0, CLOSE_MATCHES)
    .map(({ product }) => product)
}
