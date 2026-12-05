/**
 * A business's own colors and logo on screen. The business's colors are handed
 * to the stylesheet as --business-* variables; `assets/main.css` turns them into
 * the screen's colors for each appearance (light, dark, high contrast), falling
 * back to Stellara's brand for anything the business has not set. Colors come
 * from the database and are checked here again: only a six-digit hex code reaches the page.
 */

export interface BusinessBrand {
  /** Shown at the start of the bar on a desk. */
  name?: string
  /** Main actions and entered quantities. */
  primary?: string
  /** Text and icons on the primary color. */
  onPrimary?: string
  /** The business's second (secondary) color: the chosen tab and links. */
  bar?: string
  /** How the bars are colored: the page's own color (neutral, the default), the main color, or `barColor`. */
  barStyle?: string
  barColor?: string
  /** The bottom toolbar on a phone: neutral (the default), or the same as the top bar. */
  bottomBar?: string
  onBar?: string
  /** The top bar in dark appearance. */
  barDark?: string
  onBarDark?: string
  /** The page's background in light appearance. */
  background?: string
  /** A small photo beside each product; off only when the business turns it off. */
  productPhotos?: boolean
  /** Addresses of the business's images for the top bar: the app icon on phones, the wordmark (for light and for dark bars) on a desk. */
  mark?: { icon?: string; wordmark?: string; wordmarkDark?: string }
}

/** What leads the top bar in place of the business's name: the icon on a phone, a wordmark on a desk. */
export interface BarMark {
  icon?: string
  wordmark?: string
}

import { BASE_PRIMARY, barFills } from '@core/barColors'
import { contrast, readableGround, readableOnWhite, showsOnWhite, textOn } from '@core/contrast'
import { toOklch, tintedNeutrals } from '@core/neutrals'

import type { Theme } from './appearance'

const HEX = /^#[0-9a-f]{6}$/i
/** The fills of counts on a bar's buttons in light appearance: the problem red, and Stellara's own main color. Keep in step with `main.css`. */
const PROBLEM = '#b42318'
/** A count's fill shows against the bar from 3 to 1; below that it is ringed in the bar's text color. */
const BADGE_SHOWS = 3
/** The problem red in dark appearance. Keep in step with `main.css`. */
const PROBLEM_DARK = '#ff9b91'
/** A red icon (Cancel, Void) shows against the bar from 3 to 1; below that it takes the bar's text color. */
const RED_SHOWS = 3

const fields: [keyof BusinessBrand, string][] = [
  ['primary', '--business-primary'],
  ['onPrimary', '--business-on-primary'],
  ['background', '--business-ground'],
]
const valid = (value: unknown) => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : undefined)

/**
 * The CSS variables a brand sets. Any color that is not a six-digit hex code is left out, so the
 * default applies. Text on the brand color and on the bars is chosen for contrast when the business
 * has not set it, and a light brand color gets a darker shade for text on the page. A background
 * too dark for the page's text is left out. The bars keep the page's color until the business colors
 * them (`barFills`); its secondary color marks the chosen tab and links.
 */
export function brandVariables(brand: BusinessBrand | undefined): Record<string, string> {
  const variables: Record<string, string> = {}
  for (const [field, name] of fields) {
    const value = valid(brand?.[field])
    // A background the page's text would not read on is left out, as the settings refuse it.
    if (value && (field !== 'background' || readableGround(value))) variables[name] = value
  }
  const primary = variables['--business-primary']
  if (primary) {
    variables['--business-on-primary'] ??= textOn(primary)
    const text = readableOnWhite(primary)
    if (text !== primary) variables['--business-text'] = text
  }
  const { top, bottom } = barFills(brand)
  if (top) {
    const onTop = valid(brand?.onBar) ?? textOn(top)
    variables['--business-bar'] = top
    variables['--business-on-bar'] = onTop
    if (contrast(PROBLEM, top) < RED_SHOWS) variables['--business-red-on-bar'] = onTop
    const dark = valid(brand?.barDark)
    if (dark) {
      variables['--business-bar-dark'] = dark
      variables['--business-on-bar-dark'] = valid(brand?.onBarDark) ?? textOn(dark)
      if (contrast(PROBLEM_DARK, dark) < RED_SHOWS) variables['--business-red-on-bar-dark'] = variables['--business-on-bar-dark']
    }
    if (bottom) {
      variables['--business-bottom-bar'] = bottom
      variables['--business-on-bottom-bar'] = onTop
      if (variables['--business-red-on-bar']) variables['--business-red-on-bottom-bar'] = onTop
      if (dark) {
        variables['--business-bottom-bar-dark'] = dark
        variables['--business-on-bottom-bar-dark'] = variables['--business-on-bar-dark'] ?? textOn(dark)
        if (variables['--business-red-on-bar-dark']) variables['--business-red-on-bottom-bar-dark'] = variables['--business-on-bottom-bar-dark']
      }
    }
    if ([PROBLEM, primary ?? BASE_PRIMARY].some((fill) => contrast(fill, top) < BADGE_SHOWS)) variables['--business-bar-badge-ring'] = onTop
  }
  // The business's second color: the chosen tab and links, where it shows on a light page.
  const secondary = valid(brand?.bar)
  if (secondary && showsOnWhite(secondary)) {
    variables['--business-secondary'] = secondary
    variables['--business-on-secondary'] = textOn(secondary)
    variables['--business-secondary-text'] = readableOnWhite(secondary)
  }
  return variables
}

/** A page color with at least this much chroma sets the greys' hue; a near-grey page leaves it to the main color. */
const COLORED_PAGE = 0.01

/**
 * The greys a brand sets (owner, 2026-12-05): the default greys, leaning a little toward the
 * business's page color when it has a colored one, else toward its main color, in light and in
 * dark appearance. High contrast keeps its plain greys. Nothing without a brand color.
 */
export function neutralVariables(brand: BusinessBrand | undefined): Record<string, string> {
  const background = valid(brand?.background)
  const ground = background && readableGround(background) ? background : undefined
  const seed = ground && toOklch(ground).c >= COLORED_PAGE ? ground : valid(brand?.primary)
  const variables: Record<string, string> = {}
  for (const [role, hex] of Object.entries(tintedNeutrals(seed, 'light', ground))) variables[`--business-grey-${role}`] = hex
  for (const [role, hex] of Object.entries(tintedNeutrals(seed, 'dark'))) variables[`--business-grey-${role}-dark`] = hex
  return variables
}

/** Every grey a brand may set, light and dark. */
const greyVariables = (['ink', 'muted', 'faint', 'line', 'edge', 'off', 'line-strong', 'ground', 'well', 'tap', 'chosen', 'card-line', 'track', 'thumb', 'key', 'pill'] as const).flatMap((role) => [`--business-grey-${role}`, `--business-grey-${role}-dark`])

/** Every variable a brand may set, so a new brand replaces all of an earlier one's. */
const allVariables = [
  ...greyVariables,
  ...fields.map(([, name]) => name),
  '--business-text',
  '--business-bar',
  '--business-on-bar',
  '--business-bar-dark',
  '--business-on-bar-dark',
  '--business-bottom-bar',
  '--business-on-bottom-bar',
  '--business-bottom-bar-dark',
  '--business-on-bottom-bar-dark',
  '--business-bar-badge-ring',
  '--business-red-on-bar',
  '--business-red-on-bar-dark',
  '--business-red-on-bottom-bar',
  '--business-red-on-bottom-bar-dark',
  '--business-secondary',
  '--business-on-secondary',
  '--business-secondary-text',
]

/** Hands a brand to the page, replacing any earlier one. */
export function applyBrand(brand: BusinessBrand | undefined): void {
  const root = document.documentElement
  for (const name of allVariables) root.style.removeProperty(name)
  for (const [name, value] of Object.entries({ ...brandVariables(brand), ...neutralVariables(brand) })) root.style.setProperty(name, value)
  matchStatusBar()
}

/** Colors the phone's status bar like the top bar, for the current brand and appearance. */
export function matchStatusBar(): void {
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--brand-bar').trim()
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
}

/** The top bar's color in an appearance, as `assets/main.css` works it out. */
function barColor(brand: BusinessBrand | undefined, theme: Theme): string {
  const { top } = barFills(brand)
  if (theme === 'dark') return (top && valid(brand?.barDark)) || '#000000'
  if (theme === 'contrast') return top ?? '#ffffff'
  return top ?? (brand?.background && HEX.test(brand.background) && readableGround(brand.background) ? brand.background : '#f5f5f7')
}

/**
 * The business's images for the top bar, in place of its name. The wordmark is the one made for the
 * bar's color: the dark-mode one on a dark bar (a dark bar in light mode included), the light-mode
 * one on a light bar; without that one, the name stays. The app icon is a filled square and reads on
 * any bar. Never Stellara's images: a business without its own keeps its name.
 */
export function barMark(brand: BusinessBrand | undefined, theme: Theme): BarMark {
  const dark = textOn(barColor(brand, theme)) === '#ffffff'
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
