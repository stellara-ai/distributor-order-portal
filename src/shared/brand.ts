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
  /** Words and icons on the main color, and on the second: auto (the default), white or black. */
  primaryText?: string
  secondaryText?: string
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
  /** How the greys lean: toward the business's colors (auto, the default), not at all, warm, cool, or toward `greyColor` (custom). */
  neutral?: string
  greyColor?: string
  /** Glass on the bottom bars, and on sheets, drawers and dialogs: 0 (solid, the default) to 100. */
  toolbarGlass?: number
  sheetGlass?: number
  dialogGlass?: number
  /** How far cards, and buttons that do something, stand off the page: flat, soft (the look's own, the default) or lifted. */
  cardDepth?: string
  buttonDepth?: string
  /** Corners: square, rounded (the look's own, the default) or round. */
  shape?: string
  /** The font: the phone's own (the default) or one the app carries. */
  font?: string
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
import { contrast, readableGround, readableOnWhite, showsOnWhite, textOn, textOnChosen } from '@core/contrast'
import { colorsClash, depthShadows, depths, fontFamilies, fonts, glassOf, pressToward, shapeRadii, shapes } from '@core/brandStyle'
import { leanOf, neutralRoles, type NeutralTone, neutralTones, tintedNeutrals, toOklch } from '@core/neutrals'

import { lookColors } from '@/shared/looks'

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
    variables['--business-on-primary'] ??= textOnChosen(primary, brand?.primaryText)
    const text = readableOnWhite(primary)
    if (text !== primary) variables['--business-text'] = text
  }
  const { top, bottom } = barFills(brand)
  if (top) {
    // A bar in the main color carries the text the business chose for it.
    const onTop = valid(brand?.onBar) ?? (top === primary ? textOnChosen(top, brand?.primaryText) : textOn(top))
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
    variables['--business-on-secondary'] = textOnChosen(secondary, brand?.secondaryText)
    variables['--business-secondary-text'] = readableOnWhite(secondary)
  }
  return variables
}

/** A page at least this light is white to the eye: cards on it need an edge to show. */
const WHITE_PAGE = 0.985

/**
 * The greys a brand sets (owner, 2026-12-05): the look's greys, leaning as the business's neutral
 * tone says (`@core/neutrals`), in light and in dark appearance. On a page the business colored, the
 * surfaces move with it; on a white page, cards take the stronger line so they still show. High
 * contrast keeps its plain greys.
 */
export function neutralVariables(brand: BusinessBrand | undefined): Record<string, string> {
  const background = valid(brand?.background)
  const page = background && readableGround(background) ? background : undefined
  const tone: NeutralTone = (neutralTones as readonly string[]).includes(brand?.neutral ?? '') ? (brand?.neutral as NeutralTone) : 'auto'
  const lean = leanOf(tone, valid(brand?.primary), page, valid(brand?.greyColor))
  const light = lookColors('base', 'light')
  const variables: Record<string, string> = {}
  const greys = tintedNeutrals(lean, 'light', light, page)
  for (const [role, hex] of Object.entries(greys)) variables[`--business-grey-${role}`] = hex
  for (const [role, hex] of Object.entries(tintedNeutrals(lean, 'dark', lookColors('base', 'dark')))) variables[`--business-grey-${role}-dark`] = hex
  const ground = page ?? greys.ground ?? light.ground
  const strong = greys['line-strong'] ?? light['line-strong']
  if (ground && strong && toOklch(ground).l >= WHITE_PAGE) variables['--business-grey-card-line'] = strong
  return variables
}

/**
 * The rest of the look a brand sets: its corners, its font, and which way its main color goes when
 * hovered or pressed (darker, or lighter for a very dark color). Each is left out for the look's own.
 */
export function styleVariables(brand: BusinessBrand | undefined): Record<string, string> {
  const variables: Record<string, string> = {}
  const shape = (shapes as readonly string[]).includes(brand?.shape ?? '') ? (brand?.shape as (typeof shapes)[number]) : 'rounded'
  if (shape !== 'rounded') for (const [size, value] of Object.entries(shapeRadii[shape])) variables[`--business-radius-${size}`] = value
  const font = (fonts as readonly string[]).includes(brand?.font ?? '') ? (brand?.font as (typeof fonts)[number]) : 'system'
  if (font !== 'system') variables['--business-font'] = `"${fontFamilies[font]}", var(--look-font-sans)`
  const primary = valid(brand?.primary)
  if (primary && pressToward(primary) === 'white') variables['--business-press-toward'] = 'white'
  // Glass only where the business set some: at 0 the look's own panels stay.
  Object.assign(variables, glassVariables(brand))
  // Depth only where the business moved off Soft, the look's own.
  for (const [setting, part] of [['cardDepth', 'card'], ['buttonDepth', 'button']] as const) {
    const depth = (depths as readonly string[]).includes(brand?.[setting] ?? '') ? (brand?.[setting] as (typeof depths)[number]) : 'soft'
    if (depth === 'soft') continue
    variables[`--business-shadow-${part}`] = depthShadows[part][depth]
    if (depth === 'flat') variables[`--business-shadow-${part}-dark`] = 'none'
  }
  return variables
}

/** The panels a glass can be set on, and the setting for each. */
export const glassPanels = { toolbar: 'toolbarGlass', sheet: 'sheetGlass', dialog: 'dialogGlass' } as const
export type GlassPanel = keyof typeof glassPanels

/** The variables a panel's glass sets; none at 0, so the look's own panel stays. */
export function panelGlass(panel: GlassPanel, strength: number | undefined): Record<string, string> {
  if (typeof strength !== 'number' || !(strength > 0)) return {}
  const { opacity, blur } = glassOf(strength)
  return { [`--business-glass-${panel}`]: `${Math.round(opacity * 1000) / 10}%`, [`--business-glass-${panel}-blur`]: `${blur}px` }
}

function glassVariables(brand: BusinessBrand | undefined): Record<string, string> {
  return Object.assign({}, ...Object.entries(glassPanels).map(([panel, setting]) => panelGlass(panel as GlassPanel, brand?.[setting])))
}

/**
 * Shows a panel's glass at once while its slider moves, before it is saved; with no strength, puts
 * back what the brand has. The brand on screen replaces it once the save comes back.
 */
export function previewGlass(panel: GlassPanel, strength: number | undefined): void {
  const style = document.documentElement.style
  for (const name of [`--business-glass-${panel}`, `--business-glass-${panel}-blur`]) style.removeProperty(name)
  for (const [name, value] of Object.entries(panelGlass(panel, strength))) style.setProperty(name, value)
}

/** Whether a brand's main and second colors fight for attention: said on the brand screen, with a way out. */
export function brandClashes(brand: Pick<BusinessBrand, 'primary' | 'bar'> | undefined): boolean {
  return colorsClash(valid(brand?.primary), valid(brand?.bar))
}

/** Every grey a brand may set, light and dark. */
const greyVariables = neutralRoles.flatMap((role) => [`--business-grey-${role}`, `--business-grey-${role}-dark`])
const styleNames = [
  '--business-radius-sm',
  '--business-radius-md',
  '--business-radius-lg',
  '--business-radius-xl',
  '--business-font',
  '--business-press-toward',
  '--business-glass-toolbar',
  '--business-glass-toolbar-blur',
  '--business-glass-sheet',
  '--business-glass-sheet-blur',
  '--business-glass-dialog',
  '--business-glass-dialog-blur',
  '--business-shadow-card',
  '--business-shadow-card-dark',
  '--business-shadow-button',
  '--business-shadow-button-dark',
]

/** Every variable a brand may set, so a new brand replaces all of an earlier one's. */
const allVariables = [
  ...greyVariables,
  ...styleNames,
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
  for (const [name, value] of Object.entries({ ...brandVariables(brand), ...neutralVariables(brand), ...styleVariables(brand) })) root.style.setProperty(name, value)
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
