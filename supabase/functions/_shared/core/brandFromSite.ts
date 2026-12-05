/**
 * Reading a business's look from its own website (owner, 2026-12-04): its colors, its logo (for
 * light screens and, when it has one, for dark ones) and its app icon. The server reads the page,
 * its style sheets and its web-app manifest; these pure rules pick what to use. What a site declares
 * wins over what is guessed: a brand color named in its CSS, then its theme color, then the color it
 * uses most. Nothing found is invented: a piece the site does not have is left as it is.
 */

import { readableGround } from './contrast.ts'

/** What a page says about its look, as found in its HTML. */
export interface SiteFacts {
  name?: string
  themeColor?: string
  manifest?: string
  icons: SiteIcon[]
  logos: SiteLogo[]
  stylesheets: string[]
  /** The page's own style blocks. */
  css: string
}

/** An icon the site offers phones or browsers: its address and its size in pixels (0 unknown). */
export interface SiteIcon {
  url: string
  size: number
  from: 'apple' | 'icon' | 'manifest'
}

/** A logo on the page: at an address, or drawn in the page itself (an inline SVG). For dark screens when it says so. */
export interface SiteLogo {
  url?: string
  svg?: string
  dark: boolean
}

/** What a web-app manifest says. */
export interface ManifestFacts {
  name?: string
  themeColor?: string
  backgroundColor?: string
  icons: SiteIcon[]
}

/** The colors chosen for the business. Each only when found. */
export interface SiteColors {
  primary?: string
  secondary?: string
  background?: string
}

/** An image read from the site, as the browser gets it to turn into the app's own files. */
export type SiteImageType = 'png' | 'jpeg' | 'webp' | 'gif' | 'svg' | 'ico'
export interface SiteImage {
  /** Base64 of the file. */
  data: string
  type: SiteImageType
}

/** What was found on a business's website, for the brand screen (or an agent) to apply. */
export interface SiteBrand {
  /** The address read, after any redirect. */
  website: string
  name?: string
  colors: SiteColors
  logo?: SiteImage
  logoDark?: SiteImage
  /** The site's own app icon; absent when the app icon is to be made from the logo. */
  icon?: SiteImage
}

const MAX_URL = 300
const LOCAL_NAMES = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|arpa)$/

/**
 * A website address someone typed, made whole ("lamo.com" is https://lamo.com/), or undefined when
 * it is not one the server may open: only http and https, on their usual ports, to a public name.
 */
export function siteAddress(raw: string): URL | undefined {
  const typed = raw.trim()
  if (!typed || typed.length > MAX_URL) return undefined
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
  if (url.username || url.password) return undefined
  if (url.port && url.port !== '80' && url.port !== '443') return undefined
  const host = url.hostname.toLowerCase()
  // A name, never a bare address: an address could point inside the server's own network.
  if (!host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host) || LOCAL_NAMES.test(host)) return undefined
  url.hash = ''
  return url
}

/** Whether an IP address is not on the public internet (private, local, shared or reserved). */
export function isPrivateAddress(ip: string): boolean {
  const address = ip.toLowerCase()
  if (address.includes(':')) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address)
    if (mapped?.[1]) return isPrivateAddress(mapped[1])
    return address === '::' || address === '::1' || /^f[cd]/.test(address) || /^fe[89ab]/.test(address) || address.startsWith('ff')
  }
  const parts = address.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true
  const [a = 0, b = 0] = parts
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19))
  )
}

/** The kind of image from its first bytes; undefined for anything else. */
export function imageKind(bytes: Uint8Array): SiteImageType | undefined {
  const starts = (...wanted: number[]) => wanted.every((byte, index) => bytes[index] === byte)
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'png'
  if (starts(0xff, 0xd8, 0xff)) return 'jpeg'
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'webp'
  if (starts(0x47, 0x49, 0x46, 0x38)) return 'gif'
  if (starts(0x00, 0x00, 0x01, 0x00)) return 'ico'
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart().toLowerCase()
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg'
  return undefined
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'", '#x27': "'", '#x2f': '/', '#47': '/' }

function decoded(text: string): string {
  return text.replace(/&(#?[a-z0-9]+);/gi, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole)
}

/** A tag's attributes, names in lower case. */
function attributesOf(text: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const match of text.matchAll(/([^\s=/>"']+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const name = match[1]?.toLowerCase()
    if (name) found[name] = decoded(match[2] ?? match[3] ?? match[4] ?? '')
  }
  return found
}

function tagsOf(html: string, name: string): Record<string, string>[] {
  return [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'gi'))].map((match) => attributesOf(match[1] ?? ''))
}

/** A link on the page as a whole address, or undefined when it is not http or https. */
export function linkFrom(href: string | undefined, base: URL): string | undefined {
  if (!href) return undefined
  try {
    const url = new URL(href.trim(), base)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined
  } catch {
    return undefined
  }
}

/** The largest side of a "sizes" value ("180x180", "16x16 32x32", "any" for a drawing). */
function sizeOf(sizes: string | undefined): number {
  if (!sizes) return 0
  if (/\bany\b/i.test(sizes)) return 1024
  return Math.max(0, ...[...sizes.matchAll(/(\d+)\s*x\s*(\d+)/gi)].map((match) => Math.min(Number(match[1]), Number(match[2]))))
}

/** Words that say a logo is meant for dark screens. */
const DARK_WORDS = /white|inverse|reverse|negative|on-?dark|knockout|logo-?light|light-?logo/i
/** Logos of others shown on a business's page. */
const NOT_OURS = /partner|client|sponsor|award|badge|certif|payment|visa|mastercard|paypal|facebook|instagram|twitter|linkedin|youtube|tiktok|whatsapp|google|apple|app-?store|play-?store|yelp|trustpilot|bbb/i
const MAX_SVG = 200_000

/** What the page says about its look. */
export function pageFacts(html: string, base: URL): SiteFacts {
  const metas = tagsOf(html, 'meta')
  const links = tagsOf(html, 'link')
  const meta = (key: string) => metas.find((tag) => (tag.name ?? tag.property ?? '').toLowerCase() === key)

  const themes = metas.filter((tag) => (tag.name ?? '').toLowerCase() === 'theme-color')
  const lightTheme = themes.find((tag) => !/dark/i.test(tag.media ?? '')) ?? themes[0]
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]
  const name = meta('og:site_name')?.content || meta('application-name')?.content || (title ? decoded(title).split(/\s[|–—·-]\s/)[0] : undefined)

  const icons: SiteIcon[] = []
  for (const link of links) {
    const rel = (link.rel ?? '').toLowerCase()
    const url = linkFrom(link.href, base)
    if (!url) continue
    if (rel.includes('apple-touch-icon')) icons.push({ url, size: sizeOf(link.sizes) || 180, from: 'apple' })
    else if (/(^|\s)icon(\s|$)/.test(rel)) icons.push({ url, size: sizeOf(link.sizes) || (/\.svg(\?|$)/i.test(url) ? 1024 : 0), from: 'icon' })
  }

  const logos: SiteLogo[] = []
  for (const image of tagsOf(html, 'img')) {
    const words = `${image.class ?? ''} ${image.id ?? ''} ${image.alt ?? ''} ${image.src ?? ''}`
    if (!/logo/i.test(words) || NOT_OURS.test(words)) continue
    const firstSource = (image.srcset ?? image['data-srcset'] ?? '').split(',').map((part) => part.trim().split(/\s+/)[0]).find(Boolean)
    const url = linkFrom(image.src && !image.src.startsWith('data:') ? image.src : image['data-src'] ?? firstSource, base)
    if (url && !logos.some((logo) => logo.url === url)) logos.push({ url, dark: DARK_WORDS.test(words) })
  }
  // A logo drawn in the page: an SVG marked as the logo, or the first one inside something that is.
  for (const match of html.matchAll(/<(?:a|div|span|figure|header|h1)\b[^>]*(?:class|id|aria-label)\s*=\s*["'][^"']*logo[^"']*["'][^>]*>\s*(?:<(?!svg\b)[^>]+>\s*){0,3}(<svg\b[\s\S]*?<\/svg>)/gi)) {
    const svg = match[1]
    if (svg && svg.length <= MAX_SVG && !NOT_OURS.test(match[0].slice(0, 300))) logos.push({ svg: withNamespace(svg), dark: DARK_WORDS.test(match[0].slice(0, 300)) })
    if (logos.filter((logo) => logo.svg).length >= 2) break
  }
  // Else the picture in the first link home, as most sites put their logo.
  if (logos.length === 0) {
    for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]{0,800}?)<\/a>/gi)) {
      const href = linkFrom(attributesOf(match[1] ?? '').href, base)
      if (!href || new URL(href).hostname !== base.hostname || !/^\/?(?:index\.\w+)?$|^\/[a-z]{2}(?:-[a-z]{2})?\/?$/i.test(new URL(href).pathname)) continue
      const image = tagsOf(match[2] ?? '', 'img')[0]
      const url = linkFrom(image?.src && !image.src.startsWith('data:') ? image.src : image?.['data-src'], base)
      const svg = /<svg\b[\s\S]*?<\/svg>/i.exec(match[2] ?? '')?.[0]
      if (url) logos.push({ url, dark: DARK_WORDS.test(`${image?.class ?? ''} ${url}`) })
      else if (svg && svg.length <= MAX_SVG) logos.push({ svg: withNamespace(svg), dark: false })
      if (url || svg) break
    }
  }

  return {
    ...(name?.trim() ? { name: name.trim().slice(0, 120) } : {}),
    ...(lightTheme?.content && colorOf(lightTheme.content) ? { themeColor: colorOf(lightTheme.content) } : {}),
    ...(linkFrom(links.find((link) => (link.rel ?? '').toLowerCase() === 'manifest')?.href, base) ? { manifest: linkFrom(links.find((link) => (link.rel ?? '').toLowerCase() === 'manifest')?.href, base) } : {}),
    icons,
    logos,
    stylesheets: links.filter((link) => (link.rel ?? '').toLowerCase().split(/\s+/).includes('stylesheet')).map((link) => linkFrom(link.href, base)).filter((url): url is string => Boolean(url)),
    css: [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1] ?? '').join('\n'),
  }
}

/** An SVG cut from a page needs its namespace to show as an image of its own. */
function withNamespace(svg: string): string {
  return /\sxmlns\s*=/.test(svg.slice(0, svg.indexOf('>'))) ? svg : svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"')
}

/** What a web-app manifest says; nothing when it cannot be read. */
export function manifestFacts(text: string, base: URL): ManifestFacts {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { icons: [] }
  }
  if (!raw || typeof raw !== 'object') return { icons: [] }
  const manifest = raw as Record<string, unknown>
  const string = (key: string) => (typeof manifest[key] === 'string' ? (manifest[key] as string) : undefined)
  const icons = Array.isArray(manifest.icons) ? manifest.icons : []
  return {
    ...(string('name') || string('short_name') ? { name: (string('name') ?? string('short_name') ?? '').slice(0, 120) } : {}),
    ...(colorOf(string('theme_color') ?? '') ? { themeColor: colorOf(string('theme_color') ?? '') } : {}),
    ...(colorOf(string('background_color') ?? '') ? { backgroundColor: colorOf(string('background_color') ?? '') } : {}),
    icons: icons.flatMap((icon): SiteIcon[] => {
      if (!icon || typeof icon !== 'object') return []
      const { src, sizes } = icon as { src?: unknown; sizes?: unknown }
      const url = typeof src === 'string' ? linkFrom(src, base) : undefined
      return url ? [{ url, size: sizeOf(typeof sizes === 'string' ? sizes : undefined), from: 'manifest' }] : []
    }),
  }
}

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

const hexPart = (value: number) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')

/** A CSS color as "#rrggbb" (hex or rgb), or undefined for anything else or anything see-through. */
export function colorOf(value: string): string | undefined {
  const text = value.trim().toLowerCase()
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/.exec(text)
  if (short) return short[4] && short[4] !== 'f' ? undefined : `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(text)
  if (long) return long[2] && parseInt(long[2], 16) < 230 ? undefined : `#${long[1]}`
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(text)
  if (!rgb) return undefined
  const alpha = rgb[4] ? (rgb[4].endsWith('%') ? Number(rgb[4].slice(0, -1)) / 100 : Number(rgb[4])) : 1
  if (alpha < 0.9) return undefined
  return `#${hexPart(Number(rgb[1]))}${hexPart(Number(rgb[2]))}${hexPart(Number(rgb[3]))}`
}

function rgbOf(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}

/** A color that can carry a brand: not white, black or a gray, nor so light or dark it reads as one. */
export function isBrandLike(hex: string): boolean {
  const [r, g, b] = rgbOf(hex).map((part) => part / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (lightness < 0.12 || lightness > 0.85) return false
  const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1))
  return saturation >= 0.3
}

/** How far apart two colors look, roughly (0 the same, about 765 at most). */
function distance(a: string, b: string): number {
  const [ar, ag, ab] = rgbOf(a)
  const [br, bg, bb] = rgbOf(b)
  return Math.abs(ar - br) + Math.abs(ag - bg) + Math.abs(ab - bb)
}

/** Different enough to be a second color rather than a shade of the first. */
const DISTINCT = 90

/** The style sheets with any dark-appearance blocks taken out, so their colors are not mistaken for the light ones. */
function lightOnly(css: string): string {
  let out = ''
  let index = 0
  const opener = /@media[^{]*prefers-color-scheme\s*:\s*dark[^{]*\{|(?:\.dark|\[data-(?:theme|mode|bs-theme)\s*=\s*["']?dark["']?\])[^{]*\{/gi
  for (let match = opener.exec(css); match; match = opener.exec(css)) {
    out += css.slice(index, match.index)
    let depth = 1
    let at = match.index + match[0].length
    while (at < css.length && depth > 0) {
      if (css[at] === '{') depth++
      else if (css[at] === '}') depth--
      at++
    }
    index = at
    opener.lastIndex = at
  }
  return out + css.slice(index)
}

/** The CSS custom properties that hold a color, by name, first one kept. */
function colorVariables(css: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const match of css.matchAll(/--([\w-]+)\s*:\s*([^;}{]+)/g)) {
    const name = match[1]?.toLowerCase()
    const color = colorOf(match[2] ?? '')
    if (name && color && !found.has(name)) found.set(name, color)
  }
  return found
}

/**
 * The colors frameworks and site builders ship with (Bootstrap, Material, WordPress's palette):
 * on a page they say nothing about the business.
 */
const FRAMEWORK_COLORS = new Set([
  '#007bff', '#0069d9', '#0062cc', '#005cbf', '#0d6efd', '#0b5ed7', '#0a58ca', '#218838', '#1e7e34', '#157347', '#146c43', '#c82333', '#bd2130', '#bb2d3b', '#b02a37', '#e0a800', '#d39e00', '#138496', '#117a8b', '#6610f2', '#6f42c1', '#e83e8c', '#d63384', '#dc3545', '#fd7e14', '#ffc107', '#28a745', '#198754', '#20c997', '#17a2b8', '#0dcaf0', '#6c757d',
  '#004085', '#155724', '#721c24', '#856404', '#0c5460', '#084298', '#0f5132', '#842029', '#664d03', '#055160',
  '#6200ee', '#3700b3', '#03dac6', '#018786', '#b00020',
  '#0693e3', '#ff6900', '#cf2e2e', '#fcb900', '#7bdcb5', '#00d084', '#8ed1fc', '#9b51e0', '#f78da7', '#abb8c3',
])

/** The colors the style sheets use, most used first: each written color, and each use of a variable that holds one. */
function colorsByUse(css: string, variables: Map<string, string>): string[] {
  const counts = new Map<string, number>()
  const count = (color: string | undefined) => {
    if (color && isBrandLike(color) && !FRAMEWORK_COLORS.has(color)) counts.set(color, (counts.get(color) ?? 0) + 1)
  }
  for (const match of css.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)) count(colorOf(match[0]))
  for (const match of css.matchAll(/var\(\s*--([\w-]+)/g)) count(variables.get(match[1]?.toLowerCase() ?? ''))
  return [...counts.entries()].filter(([, uses]) => uses >= 3).sort((a, b) => b[1] - a[1]).map(([color]) => color)
}

/** The page's own background, as its body rule sets it. */
function bodyBackground(css: string, variables: Map<string, string>): string | undefined {
  const value = /(?:^|[}\s,])body\s*\{[^}]*?background(?:-color)?\s*:\s*([^;}]+)/i.exec(css)?.[1]?.trim()
  if (!value) return undefined
  const variable = /^var\(\s*--([\w-]+)/.exec(value)?.[1]
  return variable ? variables.get(variable.toLowerCase()) : colorOf(value.split(/\s+/)[0] ?? '')
}

const PRIMARY_NAMES = /^(?:color-|clr-|c-|theme-|wp--preset--color--)?(?:primary|brand|main)(?:-color|-colour|-base|-500|-600|-default)?$/
const SECONDARY_NAMES = /^(?:color-|clr-|c-|theme-|wp--preset--color--)?(?:secondary|accent|link)(?:-color|-colour|-base|-500|-600|-default)?$/
const BACKGROUND_NAMES = /^(?:color-|clr-|c-|theme-)?(?:background|bg|body-bg|page-bg|surface|base-100)(?:-color|-colour)?$/

/**
 * The business's colors from what its site declares: a main color named in its CSS, else its
 * theme color, else the one its style sheets use most; a second named color or the next most used,
 * clearly different from the first; a light page background other than white. Only colors a brand
 * can carry, and a background the app's text can be read on.
 */
export function pickColors(css: string, page: Pick<SiteFacts, 'themeColor'>, manifest: Pick<ManifestFacts, 'themeColor' | 'backgroundColor'>): SiteColors {
  const light = lightOnly(css)
  const variables = colorVariables(light)
  const named = (pattern: RegExp, fits: (hex: string) => boolean) => [...variables].find(([name, hex]) => pattern.test(name) && fits(hex))?.[1]
  const used = colorsByUse(light, variables)

  const brand = (hex: string) => isBrandLike(hex) && !FRAMEWORK_COLORS.has(hex)
  const primary = named(PRIMARY_NAMES, brand) ?? [page.themeColor, manifest.themeColor].find((hex) => hex && brand(hex)) ?? used[0]
  const distinct = (hex: string) => brand(hex) && (!primary || distance(hex, primary) >= DISTINCT)
  const secondary = named(SECONDARY_NAMES, distinct) ?? used.find(distinct)
  const pale = (hex: string) => hex !== '#ffffff' && readableGround(hex) && rgbOf(hex).every((part) => part >= 225)
  const background = named(BACKGROUND_NAMES, pale) ?? [bodyBackground(light, variables), manifest.backgroundColor].find((hex) => hex && pale(hex))

  return { ...(primary ? { primary } : {}), ...(secondary ? { secondary } : {}), ...(background ? { background } : {}) }
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

/** Phones want an app icon this size or larger; a smaller one is made from the logo instead. */
export const ICON_FROM_SITE = 180

/** The site's icons worth trying as the app icon, largest first: phones' own icons before browsers'. */
export function iconChoices(icons: readonly SiteIcon[]): SiteIcon[] {
  const order = { manifest: 0, apple: 1, icon: 2 }
  return icons.filter((icon) => icon.size >= ICON_FROM_SITE).sort((a, b) => b.size - a.size || order[a.from] - order[b.from])
}

/** The logos worth trying for light screens and for dark ones, in the page's order. */
export function logoChoices(logos: readonly SiteLogo[]): { light: SiteLogo[]; dark: SiteLogo[] } {
  return { light: logos.filter((logo) => !logo.dark), dark: logos.filter((logo) => logo.dark) }
}
