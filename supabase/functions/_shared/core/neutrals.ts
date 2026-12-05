/**
 * The app's greys, leaning a little toward the business's own color (owner, 2026-12-05). A white
 * label never keeps fixed greys: on a cream page with brown bars, cool Apple greys look borrowed.
 * Each grey keeps the lightness the default theme gives it, so every step reads as before; it only
 * takes a faint share of the business's hue, at most a little chroma, as Material's dynamic color
 * and Radix's tinted scales do. Pure: worked out once per brand, handed to the stylesheet.
 *
 * Measured in OKLCH, where equal steps of lightness look equal and a hue can be added without
 * changing how light a color looks.
 */

import { contrast, READABLE } from './contrast.ts'

/** A grey's job on screen, as `src/assets/main.css` names it (`--color-<role>`). */
export type NeutralRole =
  | 'ink'
  | 'muted'
  | 'faint'
  | 'line'
  | 'edge'
  | 'off'
  | 'line-strong'
  | 'ground'
  | 'well'
  | 'tap'
  | 'chosen'
  | 'card-line'
  | 'track'
  | 'thumb'
  | 'key'
  | 'pill'

/** What a role is: text (kept readable on the page), or a surface or line (kept a step from the page). */
type Kind = 'text' | 'surface'

interface Base {
  hex: string
  kind: Kind
}

/** The default greys in light appearance. Keep in step with `@theme` in `main.css`. */
export const LIGHT_GREYS: Readonly<Record<NeutralRole, Base>> = {
  ink: { hex: '#1d1d1f', kind: 'text' },
  muted: { hex: '#68686d', kind: 'text' },
  faint: { hex: '#68686d', kind: 'text' },
  line: { hex: '#e8e8ed', kind: 'surface' },
  edge: { hex: '#86868b', kind: 'text' },
  off: { hex: '#d2d2d7', kind: 'surface' },
  'line-strong': { hex: '#d2d2d7', kind: 'surface' },
  ground: { hex: '#f5f5f7', kind: 'surface' },
  well: { hex: '#eeeef1', kind: 'surface' },
  tap: { hex: '#d2d2d7', kind: 'surface' },
  chosen: { hex: '#ffffff', kind: 'surface' },
  'card-line': { hex: '#e4e4e9', kind: 'surface' },
  track: { hex: '#e8e8ed', kind: 'surface' },
  thumb: { hex: '#ffffff', kind: 'surface' },
  key: { hex: '#e8e8ed', kind: 'surface' },
  pill: { hex: '#e8e8ed', kind: 'surface' },
}

/** The default greys in dark appearance. Keep in step with `:root[data-theme="dark"]` in `main.css`. */
export const DARK_GREYS: Readonly<Record<NeutralRole, Base>> = {
  ink: { hex: '#f5f5f7', kind: 'text' },
  muted: { hex: '#a1a1a6', kind: 'text' },
  faint: { hex: '#a1a1a6', kind: 'text' },
  line: { hex: '#333336', kind: 'surface' },
  edge: { hex: '#86868b', kind: 'text' },
  off: { hex: '#424245', kind: 'surface' },
  'line-strong': { hex: '#424245', kind: 'surface' },
  ground: { hex: '#000000', kind: 'surface' },
  well: { hex: '#161617', kind: 'surface' },
  tap: { hex: '#424245', kind: 'surface' },
  chosen: { hex: '#1d1d1f', kind: 'surface' },
  'card-line': { hex: '#333336', kind: 'surface' },
  track: { hex: '#161617', kind: 'surface' },
  thumb: { hex: '#333336', kind: 'surface' },
  key: { hex: '#333336', kind: 'surface' },
  pill: { hex: '#333336', kind: 'surface' },
}

/**
 * How much of the business's hue a grey may carry: subtle (owner, 2026-12-05). Text carries less,
 * so it stays plainly dark; the dark appearance's greys carry less again, as a little color shows
 * more on a near-black.
 */
const CHROMA = { light: { surface: 0.011, text: 0.006 }, dark: { surface: 0.007, text: 0.004 } } as const
/** A grey never carries more than this share of the color it leans toward, so a nearly grey brand gives nearly plain greys. */
const SHARE = 0.6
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

/** One set of greys, in light or dark appearance. */
export type Neutrals = Partial<Record<NeutralRole, string>>

/**
 * The greys of one appearance leaning toward `seed`, the business's color. On a page the business
 * colored itself (`ground`, light appearance only), the surfaces and lines move with it, keeping the
 * step between them and the page the default theme has; text keeps its own lightness. Quiet text
 * stays readable on the page (4.5 to 1) and a field's border visible (3 to 1), darkening a little
 * where the tint would cost either. Without a seed nothing changes.
 */
export function tintedNeutrals(seed: string | undefined, appearance: 'light' | 'dark', ground?: string): Neutrals {
  if (!seed || !HEX.test(seed)) return {}
  const { c: seedChroma, h } = toOklch(seed)
  const greys = appearance === 'light' ? LIGHT_GREYS : DARK_GREYS
  const page = appearance === 'light' && ground && HEX.test(ground) ? ground.toLowerCase() : undefined
  const shift = page ? toOklch(page).l - toOklch(greys.ground.hex).l : 0

  const tinted: Neutrals = {}
  for (const [role, base] of Object.entries(greys) as [NeutralRole, Base][]) {
    if (role === 'ground' && page) continue
    if (PURE.has(base.hex)) continue
    const { l } = toOklch(base.hex)
    const c = Math.min(CHROMA[appearance][base.kind], seedChroma * SHARE)
    tinted[role] = fromOklch({ l: base.kind === 'surface' ? l + shift : l, c, h })
  }

  const on = page ?? tinted.ground ?? greys.ground.hex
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
  return tinted
}
