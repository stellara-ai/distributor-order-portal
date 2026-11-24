/** The width of a list's quantity column: at least `minimum`, and wide enough for its longest quantity, so they all line up. In rem, for bold text at 1.125rem. */
export function quantityColumn(quantities: readonly string[], minimum: number): string {
  const longest = Math.max(0, ...quantities.map((text) => text.length))
  return `${Math.max(minimum, Math.round(longest * 70) / 100)}rem`
}
