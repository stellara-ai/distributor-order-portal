/**
 * A business's own colours and logo on screen. Without them the app shows
 * Stellara's defaults from `assets/main.css`. Colours come from the database
 * and are checked here again: only a six-digit hex code ever reaches the page.
 */

export interface BusinessBrand {
  /** Main actions and entered quantities. */
  primary: string
  /** Text and icons on the primary colour. */
  onPrimary: string
  /** The top bar, when it should differ from the primary colour. */
  bar?: string
  onBar?: string
  /** The symbol on phones, the full word mark on wider screens; both drawn for the bar's colour. */
  logo?: { symbol: string; wordmark: string }
}

const HEX = /^#[0-9a-f]{6}$/i

/** The CSS variables a brand sets. Any colour that is not a six-digit hex code keeps the default. */
export function brandVariables(brand: BusinessBrand | undefined): Record<string, string> {
  if (!brand) return {}
  const variables: Record<string, string> = {}
  const set = (names: string[], value: string | undefined) => {
    if (value && HEX.test(value)) for (const name of names) variables[name] = value.toLowerCase()
  }
  set(['--brand-primary', '--brand-accent'], brand.primary)
  set(['--brand-contrast'], brand.onPrimary)
  set(['--brand-bar'], brand.bar)
  set(['--brand-on-bar'], brand.onBar)
  return variables
}

const ALL_VARIABLES = ['--brand-primary', '--brand-accent', '--brand-contrast', '--brand-bar', '--brand-on-bar']

/** Applies a brand to the whole page, and colours the phone's status bar to match the top bar. */
export function applyBrand(brand: BusinessBrand | undefined): void {
  const root = document.documentElement
  for (const name of ALL_VARIABLES) root.style.removeProperty(name)
  for (const [name, value] of Object.entries(brandVariables(brand))) root.style.setProperty(name, value)
  const bar = getComputedStyle(root).getPropertyValue('--brand-bar').trim()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
}
