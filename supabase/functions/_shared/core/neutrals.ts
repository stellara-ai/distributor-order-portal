/**
 * The app's greys for a business (owner, 2026-12-05). A white label never keeps fixed greys: on a
 * cream page with brown bars, cool greys look borrowed. As Radix pairs each accent with a grey
 * family (slate with blue, sage with green, sand with orange and brown, mauve with purple and red,
 * olive with lime), the business's greys lean, subtly, toward a family: the one its main color calls
 * for ("auto"), or the one it chose (warm, cool), or none (plain). A business whose page has a color
 * of its own takes that color's hue, so its greys match its page.
 *
 * Each grey keeps the lightness the look gives it, so every step reads as designed; it only takes a
 * little chroma. Text stays readable on the page and a field's border visible, darkening a little
 * where the tint would cost either. Pure: worked out once per brand, handed to the stylesheet.
 *
 * Measured in OKLCH, where equal steps of lightness look equal and a hue can be added without
 * changing how light a color looks.
 */

import { contrast, READABLE } from './contrast.ts'

/** A grey's job on screen, as `src/assets/main.css` names it (`--color-<role>`). */
export const neutralRoles = ['ink', 'muted', 'faint', 'line', 'edge', 'off', 'line-strong', 'ground', 'well', 'tap', 'chosen', 'card-line', 'track', 'thumb', 'key', 'pill'] as const
export type NeutralRole = (typeof neutralRoles)[number]

/** Text, kept readable on the page; everything else is a surface or a line, kept a step from the page. */
const TEXT = new Set<NeutralRole>(['ink', 'muted', 'faint', 'edge'])

/** How a business's greys lean (`brand.neutral`): toward its colors, not at all, warm, cool, or toward a color it picks (`brand.greyColor`). */
export const neutralTones = ['auto', 'plain', 'warm', 'cool', 'custom'] as const
export type NeutralTone = (typeof neutralTones)[number]

/** The grey families, by hue in OKLCH degrees, after Radix's: sand, olive, sage, slate, mauve. */
const FAMILY = { sand: 80, olive: 120, sage: 160, slate: 255, mauve: 305 } as const

/**
 * How much of a hue a grey may carry: subtle (owner, 2026-12-05). Text carries less, so it stays
 * plainly dark; the dark appearance's greys carry less again, as a little color shows more on a
 * near-black.
 */
const CHROMA = { light: { surface: 0.011, text: 0.006 }, dark: { surface: 0.007, text: 0.004 } } as const
/** A page color carries its hue into the greys only up to this share of its own chroma, so a nearly grey page gives nearly plain greys. */
const SHARE = 0.6
/** A page color with at least this much chroma sets the greys' hue in "auto". */
const COLORED_PAGE = 0.01
/** A main color with less chroma than this is a grey itself: "auto" leaves the greys plain. */
const COLORED_BRAND = 0.04
/** White cards and the black page of dark appearance stay pure: they are the paper, not a grey. */
const PURE = new Set(['#ffffff', '#000000'])

export interface Oklch {
  l: number
  c: number
  h: number
}

const HEX = /^#([0-9a-f]{6})$/i

function linear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function gamma(channel: number): number {
  const c = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, c)) * 255)
}

/** A hex color as OKLCH: lightness 0 to 1, chroma from 0 (grey), hue in degrees. */
export function toOklch(hex: string): Oklch {
  const match = HEX.exec(hex)
  if (!match?.[1]) throw new Error(`Not a color: ${hex}`)
  const value = Number.parseInt(match[1], 16)
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(linear) as [number, number, number]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 }
}

/** An OKLCH color as hex, each channel held inside what a screen shows. */
export function fromOklch({ l: L, c, h }: Oklch): string {
  const A = c * Math.cos((h * Math.PI) / 180)
  const B = c * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(gamma)
  return `#${rgb.map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

/** The grey family a color calls for, by its hue: as Radix pairs its accents with its greys. */
export function familyHue(hue: number): number {
  if (hue >= 35 && hue < 105) return FAMILY.sand
  if (hue >= 105 && hue < 135) return FAMILY.olive
  if (hue >= 135 && hue < 200) return FAMILY.sage
  if (hue >= 200 && hue < 285) return FAMILY.slate
  return FAMILY.mauve
}

/** Which way the greys lean: a hue, and the most chroma they may take from it. */
export interface Lean {
  hue: number
  /** At most this much chroma; the appearance's own limit applies under it. */
  most: number
}

/**
 * Where a business's greys lean. Plain: nowhere. Warm and cool: sand and slate. Custom: the hue of the
 * color the business picked, its own hue rather than a family's (owner, 2026-12-05); nowhere until it
 * picks one that carries color. Auto: the hue of the page the business colored, if it carries color;
 * else the family its main color calls for; nowhere for a grey main color. Every lean stays as
 * subtle as the others: only the hue is the business's.
 */
export function leanOf(tone: NeutralTone, primary: string | undefined, page: string | undefined, picked?: string): Lean | undefined {
  if (tone === 'plain') return undefined
  if (tone === 'warm') return { hue: FAMILY.sand, most: 1 }
  if (tone === 'cool') return { hue: FAMILY.slate, most: 1 }
  if (tone === 'custom') {
    if (!picked || !HEX.test(picked)) return undefined
    const { c, h } = toOklch(picked)
    return c >= COLORED_PAGE ? { hue: h, most: 1 } : undefined
  }
  if (page && HEX.test(page)) {
    const { c, h } = toOklch(page)
    if (c >= COLORED_PAGE) return { hue: h, most: c * SHARE }
  }
  if (primary && HEX.test(primary)) {
    const { c, h } = toOklch(primary)
    if (c >= COLORED_BRAND) return { hue: familyHue(h), most: 1 }
  }
  return undefined
}

/** One set of greys, in light or dark appearance. */
export type Neutrals = Partial<Record<NeutralRole, string>>

/**
 * The greys of one appearance, from the look's own (`base`), leaning as `lean` says. On a page the
 * business colored itself (`page`, light appearance only), the surfaces and lines move with it,
 * keeping the step between them and the page that the look has; text keeps its own lightness.
 * Without a lean only those moves are made, and only where there is a page of the business's own.
 */
export function tintedNeutrals(lean: Lean | undefined, appearance: 'light' | 'dark', base: Partial<Record<string, string>>, page?: string): Neutrals {
  const ground = appearance === 'light' && page && HEX.test(page) ? page.toLowerCase() : undefined
  if (!lean && !ground) return {}
  const lookGround = base.ground && HEX.test(base.ground) ? base.ground : undefined
  const shift = ground && lookGround ? toOklch(ground).l - toOklch(lookGround).l : 0

  const tinted: Neutrals = {}
  for (const role of neutralRoles) {
    const hex = base[role]
    if (!hex || !HEX.test(hex) || PURE.has(hex.toLowerCase())) continue
    if (role === 'ground' && ground) continue
    const text = TEXT.has(role)
    const own = toOklch(hex)
    const c = lean ? Math.min(CHROMA[appearance][text ? 'text' : 'surface'], lean.most) : own.c
    tinted[role] = fromOklch({ l: text ? own.l : own.l + shift, c, h: lean ? lean.hue : own.h })
  }

  const on = ground ?? tinted.ground ?? lookGround ?? '#ffffff'
  const readable = (role: NeutralRole, ratio: number) => {
    const hex = tinted[role]
    if (!hex) return
    let shade = toOklch(hex)
    for (let step = 0; step < 20 && contrast(fromOklch(shade), on) < ratio; step += 1) shade = { ...shade, l: shade.l + (appearance === 'light' ? -0.01 : 0.01) }
    tinted[role] = fromOklch(shade)
  }
  readable('ink', READABLE)
  readable('muted', READABLE)
  readable('faint', READABLE)
  readable('edge', 3)
  // On a page the business colored, each surface darker than the page keeps the step from it the
  // look designed: near white, the same step in lightness shows less.
  if (ground && lookGround) {
    for (const role of neutralRoles) {
      const own = base[role]
      if (TEXT.has(role) || !own || !HEX.test(own) || toOklch(own).l >= toOklch(lookGround).l) continue
      readable(role, contrast(own, lookGround))
    }
  }
  return tinted
}
