/**
 * The colors of a business's bars, from its brand settings. Bars are neutral (the page's own color)
 * until the business colors them: with its main color, or a color of its own. The bottom toolbar on a
 * phone is neutral too, unless the business wants it the same as the top bar. Pure: the screens, the
 * settings preview and the installed app's colors use the same answer.
 */

import { appBrand } from './appBrand.ts'

export const barStyles = ['neutral', 'main', 'custom'] as const
export type BarStyle = (typeof barStyles)[number]
export const bottomBars = ['same', 'neutral'] as const
export type BottomBar = (typeof bottomBars)[number]

/** The app's own main color, for a business that colors its bars with a main color it never set. */
export const BASE_PRIMARY = appBrand.primary

const HEX = /^#[0-9a-f]{6}$/i
const hex = (value: unknown) => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : undefined)

export interface BarSettings {
  primary?: string
  barStyle?: string
  barColor?: string
  bottomBar?: string
}

/** The top bar's and the bottom toolbar's fill; none where the bar keeps the page's own color. */
export function barFills(brand: BarSettings | undefined): { top?: string; bottom?: string } {
  const top = brand?.barStyle === 'main' ? (hex(brand.primary) ?? BASE_PRIMARY) : brand?.barStyle === 'custom' ? hex(brand.barColor) : undefined
  const bottom = brand?.bottomBar === 'same' ? top : undefined
  return { ...(top ? { top } : {}), ...(bottom ? { bottom } : {}) }
}
