/**
 * The office's views bar: each person's own row of up to 5 views, built in or saved, in their order,
 * followed by All and Views, which are always there and never stored. A new person's bar is the first
 * three built in. Pure rules, the same in the browser and on the server.
 */

/** The views built in that may sit on the bar. Unpaid (payments) is in the Views menu, not on a new bar. */
export const builtInViews = ['ready', 'needsLook', 'confirmed', 'unpaid'] as const
export type BuiltInView = (typeof builtInViews)[number]

/** How many views the bar holds, before All and Views. */
export const BAR_SIZE = 5

/** A person who never changed their bar sees the first three built in. */
export const DEFAULT_BAR: readonly string[] = ['ready', 'needsLook', 'confirmed']

export const isBuiltInView = (key: string): key is BuiltInView => (builtInViews as readonly string[]).includes(key)

/** The bar as it can be shown: a saved view deleted or no longer shared is left out, as is anything past the limit. */
export function shownBar(stored: readonly string[] | null | undefined, savedIds: readonly string[]): string[] {
  const known = new Set(savedIds)
  return (stored ?? DEFAULT_BAR).filter((key) => isBuiltInView(key) || known.has(key)).slice(0, BAR_SIZE)
}

/** Puts a view at the end of the bar. Gives undefined when the bar is full: a view must be swapped out first. */
export function addToBar(bar: readonly string[], key: string): string[] | undefined {
  if (bar.includes(key)) return [...bar]
  if (bar.length >= BAR_SIZE) return undefined
  return [...bar, key]
}

/** Puts a view in the place of one already on the bar. */
export function swapOnBar(bar: readonly string[], out: string, key: string): string[] {
  if (bar.includes(key)) return [...bar]
  return bar.map((item) => (item === out ? key : item))
}

export function removeFromBar(bar: readonly string[], key: string): string[] {
  return bar.filter((item) => item !== key)
}

/** The row's views in order, as tapped or swiped: the bar, then a view opened that is not on it, then All. */
export function rowViews(bar: readonly string[], open: string | undefined): string[] {
  const keys = open !== undefined && open !== 'all' && !bar.includes(open) ? [...bar, open] : [...bar]
  return [...keys, 'all']
}
