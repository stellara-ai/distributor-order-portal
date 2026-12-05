import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { readBrandFromWebsite, type SiteReader } from '../brandFromSite.ts'

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const page = `<html><head><title>Mercado</title><meta name="theme-color" content="#0f7b3f">
  <link rel="manifest" href="/m.json"><link rel="apple-touch-icon" href="/apple.png"></head>
  <body><img class="logo" src="/logo.png"></body></html>`

function readerWith(overrides: Partial<SiteReader> = {}): SiteReader {
  return {
    page: vi.fn(async (url: URL) => ({ url, html: page })),
    text: vi.fn(async (url: URL) => (url.pathname === '/m.json' ? JSON.stringify({ icons: [{ src: '/icon-512.png', sizes: '512x512' }] }) : undefined)),
    image: vi.fn(async (url: URL) => (url.pathname === '/icon-512.png' || url.pathname === '/logo.png' ? png : undefined)),
    ...overrides,
  }
}

const office = { may: vi.fn(async (permission: string) => permission === 'settings.manage') }
const refusal = (work: Promise<unknown>) => work.then(() => 'allowed', (error: unknown) => (error instanceof RefusedError ? `${error.refusal}:${error.message}` : error))

describe('reading the business’s brand from its website', () => {
  it('gives the colors, logo and icon found, changing nothing', async () => {
    const found = await readBrandFromWebsite(office, readerWith(), { website: 'mercado.example.com' })
    expect(found).toEqual({
      website: 'https://mercado.example.com/',
      name: 'Mercado',
      colors: { primary: '#0f7b3f' },
      logo: { data: btoa(String.fromCharCode(...png)), type: 'png' },
      icon: { data: btoa(String.fromCharCode(...png)), type: 'png' },
    })
  })

  it('asks who it is first: someone who may not change the brand is refused before anything is opened', async () => {
    const reader = readerWith()
    const stranger = { may: vi.fn(async () => false) }
    await expect(refusal(readBrandFromWebsite(stranger, reader, { website: 'mercado.example.com' }))).resolves.toBe('not_allowed:not_allowed')
    expect(reader.page).not.toHaveBeenCalled()
  })

  it('refuses an address the server may not open', async () => {
    const reader = readerWith()
    await expect(refusal(readBrandFromWebsite(office, reader, { website: 'http://169.254.169.254/latest' }))).resolves.toBe('invalid:website')
    expect(reader.page).not.toHaveBeenCalled()
  })

  it('says when the site cannot be read, or has nothing to use', async () => {
    await expect(refusal(readBrandFromWebsite(office, readerWith({ page: async () => undefined }), { website: 'mercado.example.com' }))).resolves.toBe('failed:unreachable')
    const bare = readerWith({ page: async (url) => ({ url, html: '<html><body>Hello</body></html>' }) })
    await expect(refusal(readBrandFromWebsite(office, bare, { website: 'mercado.example.com' }))).resolves.toBe('failed:nothing_found')
  })

  it('leaves the icon out when the site has none phones can use, so it is made from the logo', async () => {
    const reader = readerWith({ text: async () => undefined, image: async (url) => (url.pathname === '/logo.png' ? png : undefined) })
    const found = await readBrandFromWebsite(office, reader, { website: 'mercado.example.com' })
    expect(found.icon).toBeUndefined()
    expect(found.logo?.type).toBe('png')
  })
})
