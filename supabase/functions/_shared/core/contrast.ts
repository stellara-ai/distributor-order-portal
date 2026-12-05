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

/**
 * How well text reads on a fill, as APCA measures it (the method WCAG 3 is drafting, version
 * 0.0.98G): 0 for not at all, about 45 for large bold text such as a button's, 60 for ordinary
 * text, 90 and up for the strongest. Unlike the ratio above, it weighs light text on a color and
 * dark text on it as people see them: white on a mid blue or orange reads better than the ratio says.
 */
export function readability(text: string, fill: string): number {
  const seen = (hex: string) => {
    const [r, g, b] = channels(hex).map((part) => (part / 255) ** 2.4) as [number, number, number]
    const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b
    return y > 0.022 ? y : y + (0.022 - y) ** 1.414
  }
  const [txt, bg] = [seen(text), seen(fill)]
  const lc = bg > txt ? (bg ** 0.56 - txt ** 0.57) * 1.14 : (bg ** 0.65 - txt ** 0.62) * 1.14
  return Math.abs(lc) < 0.1 ? 0 : (Math.abs(lc) - 0.027) * 100
}

/** Text a business may put on its own colors: worked out, or always white or near-black. */
export const textChoices = ['auto', 'white', 'black'] as const
export type TextChoice = (typeof textChoices)[number]

/** Below this, words and icons on a button are hard to read (APCA, about 3 to 1 for bold text). */
const BUTTON_TEXT = 45

/** The text color that reads best on a filled color, white or near-black, as people see it (`readability`). */
export function textOn(fill: string): string {
  return readability(WHITE, fill) >= readability(INK, fill) ? WHITE : INK
}

/** The text on a business's color: the one it chose, else the one that reads best. */
export function textOnChosen(fill: string, choice: unknown): string {
  if (choice === 'white') return WHITE
  if (choice === 'black') return INK
  return textOn(fill)
}

/** The text on a business's main color as stored (`branding`), for what is drawn on the server: an invoice's headings. None for a color that is not one. */
export function onBrandColor(primary: unknown, choice: unknown): string | undefined {
  return typeof primary === 'string' && HEX.test(primary) ? textOnChosen(primary, choice) : undefined
}

/** Whether words and icons in this color would be hard to read on the fill. */
export function hardToRead(text: string, fill: string): boolean {
  return readability(text, fill) < BUTTON_TEXT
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

/**
 * What a business's two colors become on screen, and whether either needed help to read. The bar's
 * color is the second (secondary) color. Text on each is the business's choice, else worked out.
 */
export function brandColors(primary: string | undefined, bar: string | undefined, choices: { primaryText?: unknown; secondaryText?: unknown } = {}) {
  return {
    ...(primary ? { onPrimary: textOnChosen(primary, choices.primaryText), text: readableOnWhite(primary), primaryAdjusted: readableOnWhite(primary) !== primary.toLowerCase() } : {}),
    ...(bar ? { onBar: textOn(bar) } : {}),
    // The second color marks chosen tabs and links only where it shows on a light page; else the main color does.
    ...(bar && showsOnWhite(bar) ? { onSecondary: textOnChosen(bar, choices.secondaryText), secondaryText: readableOnWhite(bar) } : {}),
  }
}
