/**
 * Opens a business's website for the server, safely: only public web addresses (never one that
 * leads inside the server's own network, checked again at every redirect), a few redirects at
 * most, and limits of time and size on everything read.
 */
import { isPrivateAddress, siteAddress } from '../core/brandFromSite.ts'
import type { SiteReader } from '../use-cases/brandFromSite.ts'

const REDIRECTS = 4
const WAIT_MS = 8_000
const PAGE_BYTES = 2_000_000
const IMAGE_BYTES = 1_000_000
// Some sites answer only what looks like a browser.
const AGENT = 'Mozilla/5.0 (compatible; OrderPortal-BrandReader/1.0)'

/** The runtime's name lookup, where it has one (Deno, on the server). */
const runtime = (globalThis as { Deno?: { resolveDns?: (host: string, type: 'A' | 'AAAA') => Promise<string[]> } }).Deno

/** Whether a name leads anywhere but the public internet. Where names cannot be looked up here, the name rules alone decide. */
async function leadsInside(host: string): Promise<boolean> {
  const deno = runtime
  if (!deno?.resolveDns) return false
  const lookups = await Promise.allSettled([deno.resolveDns(host, 'A'), deno.resolveDns(host, 'AAAA')])
  const addresses = lookups.flatMap((lookup) => (lookup.status === 'fulfilled' ? lookup.value : []))
  // No answer at all: the lookup itself is not allowed here, or the name does not exist and opening it fails anyway.
  if (lookups.every((lookup) => lookup.status === 'rejected')) return false
  return addresses.some(isPrivateAddress)
}

/** The body, or undefined once it passes the limit. */
async function bodyOf(response: Response, limit: number): Promise<Uint8Array | undefined> {
  const declared = Number(response.headers.get('content-length') ?? 0)
  if (declared > limit) {
    await response.body?.cancel()
    return undefined
  }
  const reader = response.body?.getReader()
  if (!reader) return new Uint8Array()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return undefined
    }
    parts.push(value)
  }
  const whole = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    whole.set(part, at)
    at += part.byteLength
  }
  return whole
}

async function open(start: URL, accept: string, limit: number): Promise<{ url: URL; bytes: Uint8Array } | undefined> {
  let url = start
  for (let hop = 0; hop <= REDIRECTS; hop++) {
    const allowed = siteAddress(url.href)
    if (!allowed || (await leadsInside(allowed.hostname))) return undefined
    let response: Response
    try {
      response = await fetch(allowed, { redirect: 'manual', headers: { accept, 'user-agent': AGENT }, signal: AbortSignal.timeout(WAIT_MS) })
    } catch {
      return undefined
    }
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel()
      const next = response.headers.get('location')
      if (!next) return undefined
      try {
        url = new URL(next, allowed)
      } catch {
        return undefined
      }
      continue
    }
    if (!response.ok) {
      await response.body?.cancel()
      return undefined
    }
    try {
      const bytes = await bodyOf(response, limit)
      return bytes ? { url: allowed, bytes } : undefined
    } catch {
      return undefined
    }
  }
  return undefined
}

export function createSiteReader(): SiteReader {
  const decoder = new TextDecoder()
  return {
    async page(url) {
      const opened = await open(url, 'text/html,application/xhtml+xml', PAGE_BYTES)
      return opened ? { url: opened.url, html: decoder.decode(opened.bytes) } : undefined
    },
    async text(url, limit) {
      const opened = await open(url, 'text/css,application/manifest+json,application/json,*/*;q=0.5', limit)
      return opened ? decoder.decode(opened.bytes) : undefined
    },
    async image(url) {
      return (await open(url, 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8', IMAGE_BYTES))?.bytes
    },
  }
}
