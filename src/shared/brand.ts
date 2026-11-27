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
  /** The page's background in light appearance. */
  background?: string
  /** Addresses of the business's images for the top bar: the app icon on phones, the wordmark (for light and for dark bars) on a desk. */
  mark?: { icon?: string; wordmark?: string; wordmarkDark?: string }
}

/** What leads the top bar in place of the business's name: the icon on a phone, a wordmark on a desk. */
export interface BarMark {
  icon?: string
  wordmark?: string
}

import { readableGround, readableOnWhite, textOn } from '@core/contrast'

import type { Theme } from './appearance'

const HEX = /^#[0-9a-f]{6}$/i

const fields: [keyof BusinessBrand, string][] = [
  ['primary', '--business-primary'],
  ['onPrimary', '--business-on-primary'],
  ['bar', '--business-bar'],
  ['onBar', '--business-on-bar'],
  ['barDark', '--business-bar-dark'],
  ['onBarDark', '--business-on-bar-dark'],
  ['background', '--business-ground'],
]

/**
 * The CSS variables a brand sets. Any colour that is not a six-digit hex code is left out, so the
 * default applies. Text on the brand colour and on the bar is chosen for contrast when the business
 * has not set it, and a light brand colour gets a darker shade for text on the page. A background
 * too dark for the page's text is left out.
 */
export function brandVariables(brand: BusinessBrand | undefined): Record<string, string> {
  const variables: Record<string, string> = {}
  for (const [field, name] of fields) {
    const value = brand?.[field]
    // A background the page's text would not read on is left out, as the settings refuse it.
    if (typeof value === 'string' && HEX.test(value) && (field !== 'background' || readableGround(value))) variables[name] = value.toLowerCase()
  }
  const primary = variables['--business-primary']
  const bar = variables['--business-bar']
  if (primary) {
    variables['--business-on-primary'] ??= textOn(primary)
    const text = readableOnWhite(primary)
    if (text !== primary) variables['--business-text'] = text
  }
  if (bar) variables['--business-on-bar'] ??= textOn(bar)
  return variables
}

/** Hands a brand to the page, replacing any earlier one. */
export function applyBrand(brand: BusinessBrand | undefined): void {
  const root = document.documentElement
  for (const [, name] of fields) root.style.removeProperty(name)
  root.style.removeProperty('--business-text')
  for (const [name, value] of Object.entries(brandVariables(brand))) root.style.setProperty(name, value)
  matchStatusBar()
}

/** Colours the phone's status bar like the top bar, for the current brand and appearance. */
export function matchStatusBar(): void {
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--brand-bar').trim()
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
}

/** The top bar's colour in an appearance, as `assets/main.css` works it out. */
function barColour(brand: BusinessBrand | undefined, theme: Theme): string {
  const valid = (value: string | undefined) => (value && HEX.test(value) ? value : undefined)
  if (theme === 'dark') return valid(brand?.barDark) ?? '#000000'
  if (theme === 'contrast') return valid(brand?.bar) ?? '#ffffff'
  return valid(brand?.bar) ?? (brand?.background && HEX.test(brand.background) && readableGround(brand.background) ? brand.background : '#f5f5f7')
}

/**
 * The business's images for the top bar, in place of its name. The wordmark is the one made for the
 * bar's colour: the dark-mode one on a dark bar (a dark bar in light mode included), the light-mode
 * one on a light bar; without that one, the name stays. The app icon is a filled square and reads on
 * any bar. Never Stellara's images: a business without its own keeps its name.
 */
export function barMark(brand: BusinessBrand | undefined, theme: Theme): BarMark {
  const dark = textOn(barColour(brand, theme)) === '#ffffff'
  const wordmark = dark ? brand?.mark?.wordmarkDark : brand?.mark?.wordmark
  return { ...(brand?.mark?.icon ? { icon: brand.mark.icon } : {}), ...(wordmark ? { wordmark } : {}) }
}

/** Who the person is working for, as the top of their menu shows it: the business's name and app icon. */
export interface BusinessBadge {
  name: string
  icon?: string
}

/** The badge for a business, once its name is known. */
export function businessBadge(brand: BusinessBrand | undefined): BusinessBadge | undefined {
  if (!brand?.name) return undefined
  return { name: brand.name, ...(brand.mark?.icon ? { icon: brand.mark.icon } : {}) }
}

/** The business's wordmark for the page's own background: the dark-mode one in dark mode, else the light-mode one. */
export function pageWordmark(brand: BusinessBrand | undefined, theme: Theme): string | undefined {
  return theme === 'dark' ? brand?.mark?.wordmarkDark : brand?.mark?.wordmark
}
