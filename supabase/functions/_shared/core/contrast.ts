/**
 * Keeps a business's colors readable whatever it picks: the text color on a filled color, and a
 * darker shade of a light brand color for text on white. Contrast as WCAG measures it (4.5 to 1
 * for text). Pure: the settings preview and the page use the same answer.
 */

const HEX = /^#([0-9a-f]{6})$/i

function channels(hex: string): [number, number, number] {
  const match = HEX.exec(hex)
  if (!match?.[1]) throw new Error(`Not a color: ${hex}`)
  const value = Number.parseInt(match[1], 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const toHex = (rgb: readonly number[]) => `#${rgb.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`

/** How bright a color looks, 0 for black to 1 for white. */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((part) => {
    const c = part / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** From 1 (none) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

export const READABLE = 4.5
const WHITE = '#ffffff'
const INK = '#111111'

/** The grey of quiet text, the lightest text on the page's background, and the border of a field. */
const MUTED = '#68686d'
const FIELD_EDGE = '#86868b'

/** A background the page still reads on: its quietest text at 4.5 to 1, a field's border at 3 to 1. */
export function readableGround(hex: string): boolean {
  return HEX.test(hex) && contrast(hex, MUTED) >= READABLE && contrast(hex, FIELD_EDGE) >= 3
}

/** The text color that reads best on a filled color: white, or near-black. */
export function textOn(fill: string): string {
  return contrast(fill, WHITE) >= contrast(fill, INK) ? WHITE : INK
}

/** A color darkened, a little at a time, until it reads on white; the color itself when it already does. */
export function readableOnWhite(hex: string): string {
  const rgb = channels(hex)
  for (let step = 0; step <= 20; step += 1) {
    const shade = toHex(rgb.map((part) => part * (1 - step * 0.05)))
    if (contrast(shade, WHITE) >= READABLE) return shade
  }
  return INK
}

/** A second color strong enough to mark a chosen tab or a link on a light page: 3 to 1 against white. */
export function showsOnWhite(hex: string): boolean {
  return HEX.test(hex) && contrast(hex, WHITE) >= 3
}

/** Hue (0 to 360), saturation and lightness (0 to 1). */
function hsl(hex: string): [number, number, number] {
  const [r, g, b] = channels(hex).map((part) => part / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return [0, 0, lightness]
  const delta = max - min
  const saturation = delta / (1 - Math.abs(2 * lightness - 1))
  const hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4
  return [(hue * 60 + 360) % 360, saturation, lightness]
}

/**
 * A color a person could take for "problem" (red) or "waiting" (amber) on a link or a tab: a
 * clear red, orange or amber. Pale, greyed and very dark tones are not.
 */
export function nearStateColor(hex: string): boolean {
  if (!HEX.test(hex)) return false
  const [hue, saturation, lightness] = hsl(hex)
  return saturation >= 0.5 && lightness >= 0.25 && lightness <= 0.7 && (hue >= 345 || hue <= 50)
}

/** What a business's two colors become on screen, and whether either needed help to read. The bar's color is the second (secondary) color. */
export function brandColors(primary: string | undefined, bar: string | undefined) {
  return {
    ...(primary ? { onPrimary: textOn(primary), text: readableOnWhite(primary), primaryAdjusted: readableOnWhite(primary) !== primary.toLowerCase() } : {}),
    ...(bar ? { onBar: textOn(bar) } : {}),
    // The second color marks chosen tabs and links only where it shows on a light page; else the main color does.
    ...(bar && showsOnWhite(bar) ? { onSecondary: textOn(bar), secondaryText: readableOnWhite(bar) } : {}),
  }
}
