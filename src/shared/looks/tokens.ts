/**
 * A look: the app's colors, corner sizes and type, made as design tokens (owner, 2026-12-05). A look
 * is designed in Figma as Variables, with a mode for each appearance (light, dark, high contrast),
 * and exported in the W3C design-token format (DTCG) into `src/shared/looks/<look>/<appearance>.tokens.json`.
 * Here those files become the CSS variables the stylesheet reads (`--look-color-well`,
 * `--look-radius-lg`, `--look-font-sans`); a business's brand settings then sit on top.
 *
 * Called a look, not a theme, because "theme" already names the appearance (`data-theme`).
 * Pure: read by the build (the stylesheet), by the brand (the greys it tints) and by tests.
 */

/** The appearances a look may give values for; dark and high contrast give only what differs from light. */
export const appearances = ['light', 'dark', 'contrast'] as const
export type Appearance = (typeof appearances)[number]

/** One appearance of a look, flattened: `color.well` → `{ group: 'color', name: 'well', css: '#eeeef1' }`. */
export interface Token {
  group: string
  name: string
  css: string
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

const HEX = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i
const NAME = /^[a-z][a-z0-9-]*$/

function hexOf(value: Json): string | undefined {
  if (typeof value === 'string') return HEX.test(value) ? value.toLowerCase() : undefined
  // The DTCG 2025 color object, as Figma's export writes it: { colorSpace, components, alpha, hex }.
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const hex = typeof value.hex === 'string' ? value.hex.toLowerCase() : undefined
    if (!hex || !/^#[0-9a-f]{6}$/.test(hex)) return undefined
    const alpha = typeof value.alpha === 'number' ? value.alpha : 1
    return alpha >= 1 ? hex : `${hex}${Math.round(Math.max(0, alpha) * 255).toString(16).padStart(2, '0')}`
  }
  return undefined
}

function dimensionOf(value: Json): string | undefined {
  // Figma exports a number variable as a plain number, taken as pixels.
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return `${value}px`
  if (typeof value === 'string' && /^\d+(?:\.\d+)?(?:px|rem)$/.test(value)) return value
  if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.value === 'number' && (value.unit === 'px' || value.unit === 'rem')) return `${value.value}${value.unit}`
  return undefined
}

function fontOf(value: Json): string | undefined {
  const families = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  if (families.length === 0 || !families.every((family) => typeof family === 'string' && /^[\w -]+$/.test(family))) return undefined
  const generic = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-rounded', 'ui-monospace', '-apple-system', 'BlinkMacSystemFont'])
  return (families as string[]).map((family) => (generic.has(family) ? family : `"${family}"`)).join(', ')
}

/** What each group holds, and how its value is read. A token of another group, or that does not read, is refused. */
const readers: Record<string, (value: Json) => string | undefined> = { color: hexOf, radius: dimensionOf, font: fontOf }

/**
 * The tokens of one appearance of a look. Throws, naming the token, for anything the app would not
 * know what to do with, so a look exported wrongly fails the build, not the screen.
 */
export function readTokens(file: Json, where: string): Token[] {
  if (!file || typeof file !== 'object' || Array.isArray(file)) throw new Error(`${where}: not a token file`)
  const tokens: Token[] = []
  for (const [group, entries] of Object.entries(file)) {
    if (group.startsWith('$')) continue
    const read = readers[group]
    if (!read) throw new Error(`${where}: unknown group "${group}" (colors go in "color", corners in "radius", type in "font")`)
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error(`${where}: "${group}" is not a group`)
    for (const [name, token] of Object.entries(entries)) {
      if (name.startsWith('$')) continue
      if (!NAME.test(name)) throw new Error(`${where}: "${group}.${name}" is not a name the app uses (lower case and dashes)`)
      const value = token && typeof token === 'object' && !Array.isArray(token) ? token.$value : undefined
      const css = value === undefined ? undefined : read(value)
      if (!css) throw new Error(`${where}: "${group}.${name}" has no value the app can use`)
      tokens.push({ group, name, css })
    }
  }
  return tokens
}

/** A look's appearances, as the build reads them: light in full, the others only where they differ. */
export type Look = Partial<Record<Appearance, Token[]>>

/** The CSS variables of every look. The base look sits on :root; any other on :root[data-look="<name>"]. */
export function looksCss(looks: Record<string, Look>): string {
  const blocks: string[] = []
  for (const [look, parts] of Object.entries(looks)) {
    if (!NAME.test(look)) throw new Error(`Look "${look}" is not a name the app uses`)
    const scope = look === 'base' ? ':root' : `:root[data-look="${look}"]`
    for (const appearance of appearances) {
      const tokens = parts[appearance]
      if (!tokens?.length) continue
      const selector = appearance === 'light' ? scope : `${scope}[data-theme="${appearance}"]`
      blocks.push(`${selector} {\n${tokens.map((token) => `  --look-${token.group}-${token.name}: ${token.css};`).join('\n')}\n}`)
    }
  }
  return `${blocks.join('\n\n')}\n`
}

/** The tokens of one appearance with light under them, by `group.name`: what a screen in that appearance shows. */
export function resolved(look: Look, appearance: Appearance): Record<string, string> {
  const flat = (tokens: Token[] | undefined) => Object.fromEntries((tokens ?? []).map((token) => [`${token.group}.${token.name}`, token.css]))
  return { ...flat(look.light), ...(appearance === 'light' ? {} : flat(look[appearance])) }
}
