/**
 * A business's own colours and logo on screen. The business's colours are handed
 * to the stylesheet as --business-* variables; `assets/main.css` turns them into
 * the screen's colours for each appearance (light, dark, high contrast), falling
 * back to Stellara's brand for anything the business has not set. Colours come
 * from the database and are checked here again: only a six-digit hex code reaches the page.
 */

export interface BusinessBrand {
  /** Shown at the start of the bar on a desk. */
  name?: string
  /** Main actions and entered quantities. */
  primary?: string
  /** Text and icons on the primary colour. */
  onPrimary?: string
  /** The top bar in light appearances, when it should differ from the primary colour. */
  bar?: string
  onBar?: string
  /** The top bar in dark appearance. */
  barDark?: string
  onBarDark?: string
  /** The symbol on phones and the full word mark on wider screens, for light and for dark bars. */
  logo?: { symbol: string; wordmark: string; symbolDark?: string; wordmarkDark?: string }
}

const HEX = /^#[0-9a-f]{6}$/i

const fields: [keyof BusinessBrand, string][] = [
  ['primary', '--business-primary'],
  ['onPrimary', '--business-on-primary'],
  ['bar', '--business-bar'],
  ['onBar', '--business-on-bar'],
  ['barDark', '--business-bar-dark'],
  ['onBarDark', '--business-on-bar-dark'],
]

/** The CSS variables a brand sets. Any colour that is not a six-digit hex code is left out, so the default applies. */
export function brandVariables(brand: BusinessBrand | undefined): Record<string, string> {
  const variables: Record<string, string> = {}
  for (const [field, name] of fields) {
    const value = brand?.[field]
    if (typeof value === 'string' && HEX.test(value)) variables[name] = value.toLowerCase()
  }
  return variables
}

/** Hands a brand to the page, replacing any earlier one. */
export function applyBrand(brand: BusinessBrand | undefined): void {
  const root = document.documentElement
  for (const [, name] of fields) root.style.removeProperty(name)
  for (const [name, value] of Object.entries(brandVariables(brand))) root.style.setProperty(name, value)
  matchStatusBar()
}

/** Colours the phone's status bar like the top bar, for the current brand and appearance. */
export function matchStatusBar(): void {
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--brand-bar').trim()
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
}
