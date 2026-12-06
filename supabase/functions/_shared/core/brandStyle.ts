/**
 * The rest of a business's look past its colors (owner, 2026-12-05): the shape of its corners, its
 * font, how its main color answers a hover or a press, and whether its two colors fight. Pure: the
 * settings, the brand on screen and the settings preview read the same answers.
 */

import { toOklch } from './neutrals.ts'

/** Corners (`brand.shape`): nearly square, the look's own, or round. */
export const shapes = ['square', 'rounded', 'round'] as const
export type Shape = (typeof shapes)[number]

/** The corner sizes a shape sets, in place of the look's; "rounded" keeps the look's. */
export const shapeRadii: Record<Exclude<Shape, 'rounded'>, Record<'sm' | 'md' | 'lg' | 'xl', string>> = {
  square: { sm: '2px', md: '3px', lg: '4px', xl: '6px' },
  round: { sm: '6px', md: '10px', lg: '14px', xl: '20px' },
}

/** The font (`brand.font`): the phone's own, or one the app carries (`public/fonts`, each under the SIL Open Font License). */
export const fonts = ['system', 'inter', 'nunito', 'figtree', 'poppins', 'serif'] as const
export type Font = (typeof fonts)[number]

/** Each carried font's family name, as `main.css` declares it, before the phone's own as a fallback. */
export const fontFamilies: Record<Exclude<Font, 'system'>, string> = {
  inter: 'Inter',
  nunito: 'Nunito Sans',
  figtree: 'Figtree',
  poppins: 'Poppins',
  serif: 'Source Serif 4',
}

/**
 * Which way the main color goes when hovered or pressed: darker, as most colors do, or lighter for a
 * color so dark that darker would not show. Hover and press are worked out from the main color, as
 * Material and Radix do, never set by hand.
 */
export function pressToward(primary: string): 'black' | 'white' {
  return toOklch(primary).l < 0.35 ? 'white' : 'black'
}

/** Two colors fight when both are loud, about as light as each other, and far apart in hue. */
const LOUD = 0.14
const FAR = 75
const AS_LIGHT = 0.12

/**
 * Whether a main and a second color fight for attention (cyan with magenta, red with green): both
 * strongly colored, about as light, and far apart in hue. A soft second color, or a dark main color
 * with a light second one, sit together well; this says only when the pair is likely to jar.
 */
export function colorsClash(primary: string | undefined, secondary: string | undefined): boolean {
  if (!primary || !secondary || primary.toLowerCase() === secondary.toLowerCase()) return false
  const one = toOklch(primary)
  const two = toOklch(secondary)
  if (one.c < LOUD || two.c < LOUD || Math.abs(one.l - two.l) > AS_LIGHT) return false
  const apart = Math.abs(one.h - two.h) % 360
  return Math.min(apart, 360 - apart) >= FAR
}
