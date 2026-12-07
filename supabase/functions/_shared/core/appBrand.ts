/**
 * The app's own look (owner, 2026-12-06): what every business has until it sets its own, and what
 * shows before any business is known, such as on the sign-in page at an address that is no
 * business's. Colors, greys, corners, font, cards, glass and the lift of bars and buttons; never
 * images or a name, which are each business's own. Taken from the look the owner settled on.
 * The settings' defaults, the brand on screen, the installed app's colors and the documents all
 * read it, so changing it here changes the app's default everywhere.
 */

import type { CardSetting, GlassSetting } from './surfaces.ts'

export const appBrand = {
  /** The main color: main actions and entered quantities. */
  primary: '#481a54',
  /** The second color: the chosen tab and links. */
  bar: '#730394',
  barStyle: 'neutral',
  /** The bars' own color, used only when the bars are set to it. */
  barColor: '#168108',
  bottomBar: 'neutral',
  background: '#ffffff',
  neutral: 'auto',
  /** The greys' own lean, used only when the greys are set to it. */
  greyColor: '#d3f0d1',
  primaryText: 'auto',
  secondaryText: 'white',
  shape: 'square',
  font: 'poppins',
  fieldStyle: 'filled',
  buttonDepth: 'soft',
  topBarDepth: 'soft',
  topBarFlatAtRest: true,
  actionsTint: 'dark',
  card: { border: 'none', width: 1, elevation: 0, spread: -8 } satisfies CardSetting,
  glass: {
    top: { opacity: 66, blur: 12 },
    bars: { opacity: 66, blur: 12 },
    sheets: { opacity: 100, blur: 13 },
    panels: { opacity: 100, blur: 20 },
    modals: { opacity: 100, blur: 20 },
    actions: { opacity: 66, blur: 6 },
  } satisfies GlassSetting,
} as const

export type AppBrand = typeof appBrand

/**
 * A business's brand over the app's: each part the business has set wins, and each part it has not
 * is the app's. A part left empty (undefined or null) counts as not set.
 */
export function withAppBrand<T extends object>(brand: T | null | undefined): Omit<T, keyof AppBrand> & { [K in keyof AppBrand]: K extends keyof T ? NonNullable<T[K]> | AppBrand[K] : AppBrand[K] } {
  const own = Object.fromEntries(Object.entries(brand ?? {}).filter(([, value]) => value !== undefined && value !== null))
  return { ...appBrand, ...own } as never
}
