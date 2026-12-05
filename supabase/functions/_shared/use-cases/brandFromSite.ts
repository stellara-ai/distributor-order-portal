/**
 * Reading a business's look from its website (owner, 2026-12-04). Whoever may change the
 * business's brand gives its website; the server reads the page, its style sheets and its web-app
 * manifest, and answers with the colors, logos and app icon it found. It changes nothing itself:
 * the brand screen applies what came back through the usual settings and image rules, at once and
 * with Undo, and an AI agent does the same ("take our brand from lamodistributor.com").
 */
import * as z from 'zod'

import { iconChoices, imageKind, logoChoices, manifestFacts, pageFacts, pickColors, siteAddress, type SiteBrand, type SiteImage, type SiteImageType, type SiteLogo } from '../core/brandFromSite.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { Permission } from '../core/permissions.ts'
import { parsed } from './chefOrders.ts'

/** Opens addresses on the web for the server, only public ones, within limits of time and size. */
export interface SiteReader {
  /** The page, after any redirect; undefined when it cannot be read. */
  page(url: URL): Promise<{ url: URL; html: string } | undefined>
  /** A style sheet or manifest, up to `limit` bytes; undefined when it cannot be read. */
  text(url: URL, limit: number): Promise<string | undefined>
  /** An image file; undefined when it cannot be read or is too large. */
  image(url: URL): Promise<Uint8Array | undefined>
}

const input = z.object({ website: z.string().trim().min(1).max(300) })

/** At most this many of the site's style sheets are read, each up to the limit. */
const STYLESHEETS = 4
const STYLESHEET_BYTES = 600_000
const MANIFEST_BYTES = 100_000
/** At most this many tries for each image, so one slow site cannot hold the screen for long. */
const TRIES = 3

/**
 * The look of the business's website. Refused for anyone who may not change the brand, for an
 * address the server may not open (`website`), for a site that cannot be read (`unreachable`), and
 * when nothing usable was found on it (`nothing_found`).
 */
export async function readBrandFromWebsite(store: { may(permission: Permission): Promise<boolean> }, reader: SiteReader, raw: unknown): Promise<SiteBrand> {
  // The same permission saving the brand asks for, before anything is opened.
  if (!(await store.may('settings.manage'))) throw new RefusedError('not_allowed')
  const { website } = parsed(input, raw)
  const address = siteAddress(website)
  if (!address) throw new RefusedError('invalid', 'website')
  const page = await reader.page(address)
  if (!page) throw new RefusedError('failed', 'unreachable')

  const facts = pageFacts(page.html, page.url)
  const [sheets, manifestText] = await Promise.all([
    Promise.all(facts.stylesheets.slice(0, STYLESHEETS).map((sheet) => reader.text(new URL(sheet), STYLESHEET_BYTES))),
    facts.manifest ? reader.text(new URL(facts.manifest), MANIFEST_BYTES) : Promise.resolve(undefined),
  ])
  const manifest = manifestText ? manifestFacts(manifestText, page.url) : { icons: [] }
  const colors = pickColors([facts.css, ...sheets.filter((sheet): sheet is string => Boolean(sheet))].join('\n'), facts, manifest)

  const logos = logoChoices(facts.logos)
  const [logo, logoDark, icon] = await Promise.all([firstLogo(reader, logos.light), firstLogo(reader, logos.dark), firstImage(reader, iconChoices([...manifest.icons, ...facts.icons]).map((choice) => choice.url))])

  const found: SiteBrand = {
    website: page.url.href,
    ...(facts.name ?? manifest.name ? { name: facts.name ?? manifest.name } : {}),
    colors,
    ...(logo ? { logo } : {}),
    ...(logoDark ? { logoDark } : {}),
    ...(icon ? { icon } : {}),
  }
  if (Object.keys(colors).length === 0 && !logo && !logoDark && !icon) throw new RefusedError('failed', 'nothing_found')
  return found
}

const encoder = new TextEncoder()

function base64Of(bytes: Uint8Array): string {
  let text = ''
  for (let index = 0; index < bytes.length; index += 0x8000) text += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  return btoa(text)
}

function imageOf(bytes: Uint8Array): SiteImage | undefined {
  const type: SiteImageType | undefined = imageKind(bytes)
  return type ? { data: base64Of(bytes), type } : undefined
}

async function firstImage(reader: SiteReader, urls: readonly string[]): Promise<SiteImage | undefined> {
  for (const url of [...new Set(urls)].slice(0, TRIES)) {
    const bytes = await reader.image(new URL(url))
    const image = bytes ? imageOf(bytes) : undefined
    if (image) return image
  }
  return undefined
}

async function firstLogo(reader: SiteReader, logos: readonly SiteLogo[]): Promise<SiteImage | undefined> {
  for (const logo of logos.slice(0, TRIES)) {
    if (logo.svg) return imageOf(encoder.encode(logo.svg))
    const image = logo.url ? await firstImage(reader, [logo.url]) : undefined
    if (image) return image
  }
  return undefined
}
