/**
 * How a business's surfaces look (owner, 2026-12-05), in one place: glass on the panels that float
 * over the page, its cards, its text fields, and the lift of its buttons and of its top bar. Each is
 * one setting (`brand.glass`, `brand.card`, `brand.fieldStyle`, `brand.buttonDepth`,
 * `brand.topBarDepth`, `brand.topBarFlatAtRest`), checked by the schemas here,
 * and turned into the stylesheet's `--business-*` variables by `surfaceVariables`, which the brand on
 * screen and the brand screen's previews both use. `src/assets/main.css` reads the variables in one
 * block, falling back to the look's own. Pure: no screen, no storage.
 *
 * High contrast and a phone set to reduce transparency override all of it in the stylesheet: solid
 * panels, plain lines, no shadows.
 */

import * as z from 'zod'

// ---------------------------------------------------------------------------------------------- glass

/**
 * The panels that may be glass: the top bar, the bars at the bottom of a phone, sheets from the
 * bottom, side panels from the right, modals in the middle of a wider screen, and the Action Center,
 * which is its own (owner, 2026-12-06), so glass on it never clouds the sheets people read and fill in.
 */
export const glassSurfaces = ['top', 'bars', 'sheets', 'panels', 'modals', 'actions'] as const
export type GlassSurface = (typeof glassSurfaces)[number]

/**
 * Opacity: how much of a panel's own color covers what lies under it, in percent; never under 66, so
 * its words stay readable. Blur: how far what shows through is smeared, in pixels; within what a
 * phone draws smoothly.
 */
export const GLASS = { opacity: { least: 66, most: 100, step: 1 }, blur: { least: 0, most: 20, step: 1 } } as const

export interface PanelGlass {
  opacity: number
  blur: number
}
/** A solid panel: what a surface is until the business sets its glass. */
export const SOLID: PanelGlass = { opacity: GLASS.opacity.most, blur: GLASS.blur.least }

const panelGlass = z.object({
  opacity: z.number().int().min(GLASS.opacity.least).max(GLASS.opacity.most),
  blur: z.number().int().min(GLASS.blur.least).max(GLASS.blur.most),
})
/** `brand.glass`: each surface's opacity and blur; a surface left out is solid. */
export const glassSetting = z.object(Object.fromEntries(glassSurfaces.map((surface) => [surface, panelGlass.optional()])) as Record<GlassSurface, z.ZodOptional<typeof panelGlass>>).strict()
export type GlassSetting = Partial<Record<GlassSurface, PanelGlass>>

/** Clear enough, and sharp enough, that what passes under may fight with the panel's words: said, not refused. */
export function hardToRead({ opacity, blur }: PanelGlass): boolean {
  return opacity < 85 && blur < 6
}

// ---------------------------------------------------------------------------------------------- cards

export const cardBorders = ['none', 'solid', 'dashed'] as const
export type CardBorder = (typeof cardBorders)[number]
/** Elevation: how far a card stands off the page, 0 flat; spread: how far its shadow reaches past its edges, in pixels. */
export const CARD = { width: { least: 1, most: 3, step: 1 }, elevation: { least: 0, most: 100, step: 5 }, spread: { least: -8, most: 8, step: 1 } } as const
/** The elevation the look's own card shadow is closest to: where the slider starts until the business moves it. */
export const LOOK_ELEVATION = 30

/** `brand.card`: its border (none, solid, dashed) and that border's width, its elevation and its shadow's spread; anything left out is the look's. */
export const cardSetting = z
  .object({
    border: z.enum(cardBorders).optional(),
    width: z.number().int().min(CARD.width.least).max(CARD.width.most).optional(),
    elevation: z.number().int().min(CARD.elevation.least).max(CARD.elevation.most).optional(),
    spread: z.number().int().min(CARD.spread.least).max(CARD.spread.most).optional(),
  })
  .strict()
export type CardSetting = z.infer<typeof cardSetting>

/**
 * Picture cards (owner, 2026-12-12): the product cards and the favorite cards, each with a look of its
 * own, apart from `brand.card`: the same border, width, elevation and spread, and corners. Unset, a
 * picture card has a hairline edge, a soft lift and medium corners, whatever the other cards are.
 */
export const pictureCards = ['product', 'favorite'] as const
export type PictureCard = (typeof pictureCards)[number]
export const pictureCorners = ['small', 'medium', 'large'] as const
export type PictureCorners = (typeof pictureCorners)[number]
export const PICTURE_CORNER_PX: Record<PictureCorners, number> = { small: 8, medium: 16, large: 24 }
/** Where a picture card's own lift starts on the slider until the business moves it. */
export const PICTURE_ELEVATION = 40
export const pictureCardSetting = cardSetting.extend({ corners: z.enum(pictureCorners).optional() }).strict()
export type PictureCardSetting = z.infer<typeof pictureCardSetting>

const shadowDrop = (elevation: number) => ({ y: Math.round(elevation * 0.16), blur: Math.round(elevation * 0.4) })

/** How far below its edge a card's shadow reaches: its drop, its blur and its spread. */
export function cardShadowReach(elevation: number, spread: number): number {
  if (elevation <= 0) return 2
  const { y, blur } = shadowDrop(elevation)
  return y + blur + Math.max(spread, 0)
}

/**
 * The most any card's shadow can reach below it, at the highest elevation and spread a business may
 * set: the room every scroll area leaves after its last card, so its edge and whole shadow show
 * (owner, 2026-12-06). The stylesheet's `--shadow-room` is this, in pixels.
 */
export const SHADOW_ROOM = cardShadowReach(CARD.elevation.most, CARD.spread.most)

/**
 * A card's shadow at an elevation and spread: a short contact shadow and a longer, softer one that
 * grows and darkens with the elevation, as Material's elevation scale does. Flat at 0.
 */
export function cardShadow(elevation: number, spread: number): string {
  if (elevation <= 0) return 'none'
  const { y, blur } = shadowDrop(elevation)
  const alpha = Math.round((0.04 + elevation * 0.0012) * 255)
  return `0 1px 2px #0000000f, 0 ${y}px ${blur}px ${spread}px #000000${alpha.toString(16).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------------------------- fields

/**
 * A text field: outlined (a line all round, the look's own), filled (a grey fill, no line), or
 * underlined (only the line under it). Its corners are the look's, whatever the business's corners
 * (owner, 2026-12-06): a field that turned into a pill would read as a button.
 */
export const fieldStyles = ['outlined', 'filled', 'underlined'] as const
export type FieldStyle = (typeof fieldStyles)[number]

// ---------------------------------------------------------------------------------------------- buttons

/** How far the buttons that do something stand off the page: no shadow, the look's own, or a longer, softer one. */
export const depths = ['flat', 'soft', 'lifted'] as const
export type Depth = (typeof depths)[number]
const BUTTON_SHADOW: Record<Exclude<Depth, 'soft'>, string> = { flat: 'none', lifted: '0 1px 1px #0000000f, 0 3px 8px -2px #0000002e' }
/** The top bar's shadow on what lies under it, so it rests on top of the screen: none, the app's own, or a longer one. */
const TOP_BAR_SHADOW: Record<Exclude<Depth, 'soft'>, string> = { flat: 'none', lifted: '0 1px 2px #00000014, 0 6px 16px -4px #0000002e' }

// ---------------------------------------------------------------------------------------------- the Action Center

/**
 * The Action Center's tint (owner, 2026-12-06): Auto follows the app's appearance (near white in light,
 * the card grey in dark), Light keeps it near white even in dark, Dark makes it dark glass, white
 * icons and words, even in light. Three choices, not a slider: a middle grey reads with neither black
 * nor white words. High contrast overrides it.
 */
export const actionTints = ['auto', 'light', 'dark'] as const
export type ActionTint = (typeof actionTints)[number]
/** A business's tint, Auto for anything unknown. */
export function actionTintOf(choices: Pick<Surfaces, 'actionsTint'> | undefined): ActionTint {
  return actionTints.find((tint) => tint === choices?.actionsTint) ?? 'auto'
}

// ---------------------------------------------------------------------------------------------- variables

/** A business's surface choices, as its brand carries them; anything unknown is ignored. */
export interface Surfaces {
  glass?: unknown
  card?: unknown
  fieldStyle?: unknown
  buttonDepth?: unknown
  topBarDepth?: unknown
  /** The top bar flat, no shadow, until something scrolls under it (owner, 2026-12-06). */
  topBarFlatAtRest?: unknown
  /** The Action Center's tint: `actionTints`. Set on the page as an attribute, not a variable. */
  actionsTint?: unknown
  /** The product cards and the favorite cards: `pictureCardSetting`. */
  productCard?: unknown
  favoriteCard?: unknown
}

/** Every variable `surfaceVariables` may set, so a new set replaces all of an earlier one's. */
export const surfaceVariableNames = [
  ...glassSurfaces.flatMap((surface) => [`--business-${surface}-opacity`, `--business-${surface}-blur`]),
  '--business-card-shadow',
  '--business-card-shadow-dark',
  '--business-card-edge-width',
  '--business-card-edge-style',
  '--business-field-fill',
  '--business-field-line',
  '--business-field-edges',
  '--business-field-radius',
  '--business-button-shadow',
  '--business-button-shadow-dark',
  '--business-top-bar-shadow',
  '--business-top-bar-shadow-dark',
  '--business-top-bar-rest-shadow',
  ...pictureCards.flatMap((kind) => ['edge-width', 'edge-style', 'shadow', 'shadow-dark', 'radius'].map((part) => `--business-${kind}-card-${part}`)),
] as const

/**
 * The stylesheet variables for a business's surfaces. Only what differs from the look's own is set:
 * a solid panel, a card or field as the look has it, and Soft buttons set nothing. A value the
 * schemas refuse is left out, so the look's applies.
 */
export function surfaceVariables(choices: Surfaces | undefined): Record<string, string> {
  const variables: Record<string, string> = {}

  const glass = glassSetting.safeParse(choices?.glass ?? {})
  if (glass.success) {
    for (const surface of glassSurfaces) {
      const panel = glass.data[surface]
      if (!panel || (panel.opacity === SOLID.opacity && panel.blur === SOLID.blur)) continue
      variables[`--business-${surface}-opacity`] = `${panel.opacity}%`
      variables[`--business-${surface}-blur`] = `${panel.blur}px`
    }
  }

  const card = cardSetting.safeParse(choices?.card ?? {})
  if (card.success) {
    const { border, width, elevation, spread } = card.data
    if (border === 'none') variables['--business-card-edge-width'] = '0px'
    else {
      if (border === 'dashed') variables['--business-card-edge-style'] = 'dashed'
      if (width !== undefined && width !== CARD.width.least) variables['--business-card-edge-width'] = `${width}px`
    }
    if (elevation !== undefined || (spread !== undefined && spread !== 0)) {
      variables['--business-card-shadow'] = cardShadow(elevation ?? LOOK_ELEVATION, spread ?? 0)
      // A shadow hardly shows on black: dark keeps the look's, but for a flat card.
      if (elevation === 0) variables['--business-card-shadow-dark'] = 'none'
    }
  }

  const field = fieldStyles.find((style) => style === choices?.fieldStyle)
  if (field === 'filled') {
    // The line is there but clear, so a refused value still shows its red line.
    variables['--business-field-fill'] = 'var(--color-well)'
    variables['--business-field-line'] = 'transparent'
  } else if (field === 'underlined') {
    variables['--business-field-fill'] = 'transparent'
    variables['--business-field-edges'] = '0 0 2px 0'
    variables['--business-field-radius'] = '0'
  }

  const button = depths.find((depth) => depth === choices?.buttonDepth)
  if (button && button !== 'soft') {
    variables['--business-button-shadow'] = BUTTON_SHADOW[button]
    if (button === 'flat') variables['--business-button-shadow-dark'] = 'none'
  }

  const topBar = depths.find((depth) => depth === choices?.topBarDepth)
  if (topBar && topBar !== 'soft') {
    variables['--business-top-bar-shadow'] = TOP_BAR_SHADOW[topBar]
    if (topBar === 'flat') variables['--business-top-bar-shadow-dark'] = 'none'
  }
  if (choices?.topBarFlatAtRest === true) variables['--business-top-bar-rest-shadow'] = 'none'

  for (const kind of pictureCards) {
    const picture = pictureCardSetting.safeParse((kind === 'product' ? choices?.productCard : choices?.favoriteCard) ?? {})
    if (!picture.success) continue
    const { border, width, elevation, spread, corners } = picture.data
    const name = (part: string) => `--business-${kind}-card-${part}`
    if (border === 'none') variables[name('edge-width')] = '0px'
    else {
      if (border === 'dashed') variables[name('edge-style')] = 'dashed'
      if (width !== undefined) variables[name('edge-width')] = `${width}px`
    }
    if (elevation !== undefined || (spread !== undefined && spread !== 0)) {
      variables[name('shadow')] = cardShadow(elevation ?? PICTURE_ELEVATION, spread ?? 0)
      if (elevation === 0) variables[name('shadow-dark')] = 'none'
    }
    if (corners) variables[name('radius')] = `${PICTURE_CORNER_PX[corners]}px`
  }
  return variables
}
