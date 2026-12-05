import { describe, expect, it } from 'vitest'

import { colorOf, iconChoices, imageKind, isBrandLike, isPrivateAddress, manifestFacts, pageFacts, pickColors, siteAddress } from '../brandFromSite.ts'

const base = new URL('https://www.mercado.example.com/es/')

describe('the website someone gives', () => {
  it('is made whole, and kept to the public web', () => {
    expect(siteAddress('mercado.example.com')?.href).toBe('https://mercado.example.com/')
    expect(siteAddress(' http://mercado.example.com/about#team ')?.href).toBe('http://mercado.example.com/about')
    for (const refused of ['', 'mercado', 'ftp://mercado.example.com', 'https://127.0.0.1', 'https://[::1]/', 'http://localhost:3000', 'https://printer.local', 'https://user:secret@mercado.example.com', 'https://mercado.example.com:8443']) {
      expect(siteAddress(refused)).toBeUndefined()
    }
  })

  it('never leads inside a network', () => {
    for (const inside of ['10.0.0.5', '127.0.0.1', '169.254.169.254', '172.20.1.1', '192.168.1.10', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) expect(isPrivateAddress(inside)).toBe(true)
    for (const outside of ['104.18.2.3', '8.8.8.8', '2606:4700::1111']) expect(isPrivateAddress(outside)).toBe(false)
  })
})

describe('what a page says about its look', () => {
  const html = `<!doctype html><html><head>
    <title>Mercado Foods | Wholesale</title>
    <meta name="theme-color" content="#0F7B3F">
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#111111">
    <link rel="apple-touch-icon" href="/apple.png">
    <link rel="icon" type="image/png" sizes="32x32" href="/fav32.png">
    <link rel="manifest" href="/site.webmanifest">
    <link rel="stylesheet" href="https://cdn.example.com/site.css">
    <style>:root{--brand: #0f7b3f; --accent:#f59e0b}</style>
  </head><body>
    <header><a class="site-logo" href="/"><img src="/img/logo.png" alt="Mercado Foods logo"></a></header>
    <img class="partner-logo" src="/img/visa-logo.png">
    <footer><img class="logo logo-white" data-src="/img/logo-white.png" alt="logo"></footer>
  </body></html>`

  it('finds its name, theme color, icons, manifest, style sheets and its own logos', () => {
    const facts = pageFacts(html, base)
    expect(facts).toMatchObject({
      name: 'Mercado Foods',
      themeColor: '#0f7b3f',
      manifest: 'https://www.mercado.example.com/site.webmanifest',
      stylesheets: ['https://cdn.example.com/site.css'],
      icons: [
        { url: 'https://www.mercado.example.com/apple.png', size: 180, from: 'apple' },
        { url: 'https://www.mercado.example.com/fav32.png', size: 32, from: 'icon' },
      ],
      logos: [
        { url: 'https://www.mercado.example.com/img/logo.png', dark: false },
        { url: 'https://www.mercado.example.com/img/logo-white.png', dark: true },
      ],
    })
    expect(facts.css).toContain('--brand')
  })

  it('takes a logo drawn in the page, ready to show as an image of its own', () => {
    const facts = pageFacts('<a class="navbar-brand logo" href="/"><svg viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg></a>', base)
    expect(facts.logos).toEqual([{ svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0h10v10z"/></svg>', dark: false }])
  })

  it('takes the picture in the link home when no image says it is the logo', () => {
    const facts = pageFacts('<header><a href="/"><img class="mark" src="/images/walnut.png" alt="Mercado"></a></header><a href="/about"><img src="/team.jpg"></a>', base)
    expect(facts.logos).toEqual([{ url: 'https://www.mercado.example.com/images/walnut.png', dark: false }])
  })

  it('reads a manifest, and nothing from one that is not', () => {
    const manifest = manifestFacts(JSON.stringify({ name: 'Mercado', theme_color: '#0f7b3f', background_color: '#fbf7ee', icons: [{ src: 'icon-512.png', sizes: '512x512' }, { src: 'icon-192.png', sizes: '192x192' }] }), base)
    expect(manifest).toEqual({
      name: 'Mercado',
      themeColor: '#0f7b3f',
      backgroundColor: '#fbf7ee',
      icons: [
        { url: 'https://www.mercado.example.com/es/icon-512.png', size: 512, from: 'manifest' },
        { url: 'https://www.mercado.example.com/es/icon-192.png', size: 192, from: 'manifest' },
      ],
    })
    expect(manifestFacts('not json', base)).toEqual({ icons: [] })
  })

  it('offers the largest icon phones can use, the manifest’s first; never a favicon', () => {
    const choices = iconChoices([
      { url: 'a', size: 180, from: 'apple' },
      { url: 'f', size: 32, from: 'icon' },
      { url: 'm', size: 512, from: 'manifest' },
    ])
    expect(choices.map((icon) => icon.url)).toEqual(['m', 'a'])
  })
})

describe('the business’s colors', () => {
  it('reads CSS colors, and leaves out what is see-through or not a color', () => {
    expect(colorOf('#0F7B3F')).toBe('#0f7b3f')
    expect(colorOf('#abc')).toBe('#aabbcc')
    expect(colorOf('rgb(15, 123, 63)')).toBe('#0f7b3f')
    expect(colorOf('rgb(15 123 63 / 50%)')).toBeUndefined()
    expect(colorOf('var(--x)')).toBeUndefined()
  })

  it('takes only colors a brand can carry', () => {
    expect(isBrandLike('#0f7b3f')).toBe(true)
    for (const plain of ['#ffffff', '#000000', '#777777', '#f5f5f7']) expect(isBrandLike(plain)).toBe(false)
  })

  it('prefers a color the site names as its brand, then a clearly different second one', () => {
    const css = ':root{--color-primary:#0f7b3f;--color-secondary:#13804a;--accent:#f59e0b;--background:#fbf7ee}'
    expect(pickColors(css, { themeColor: '#2563eb' }, {})).toEqual({ primary: '#0f7b3f', secondary: '#f59e0b', background: '#fbf7ee' })
  })

  it('falls back to the theme color, then to what the style sheets use most', () => {
    expect(pickColors('', { themeColor: '#0f7b3f' }, {})).toEqual({ primary: '#0f7b3f' })
    const css = '.a{color:#c2410c}.b{color:#c2410c}.c{background:#c2410c}.d{color:#1d4ed8}.e{color:#1d4ed8}.f{border-color:#1d4ed8}'
    expect(pickColors(css, {}, {})).toEqual({ primary: '#c2410c', secondary: '#1d4ed8' })
  })

  it('counts each use of a color variable, as a site with colors named by hue uses them', () => {
    const css = ':root{--green:#5a7a3f;--brown:#521f12;--gold:#e8b54a;--cream:#f6f1e5} body{background:var(--cream)} h1,h2,a{color:var(--brown)} .x{color:var(--brown)} .y{border-color:var(--brown)} .b{background:var(--gold)} .c{color:var(--gold)} .d{fill:var(--gold)} .e{color:var(--green)}'
    expect(pickColors(css, {}, {})).toEqual({ primary: '#521f12', secondary: '#e8b54a', background: '#f6f1e5' })
  })

  it('takes no framework’s default colors for the business’s own', () => {
    const css = '.btn-primary{background:#007bff}.a{color:#007bff}.b{color:#007bff}.alert{color:#004085}.c{color:#004085}.d{color:#004085}'
    expect(pickColors(css, { themeColor: '#0d6efd' }, {})).toEqual({})
  })

  it('does not mistake the dark appearance for the light one', () => {
    const css = '@media (prefers-color-scheme: dark){:root{--primary:#a3e635}} :root{--primary:#166534}'
    expect(pickColors(css, {}, {}).primary).toBe('#166534')
  })

  it('keeps a page background only when it is light, not white, and readable', () => {
    expect(pickColors(':root{--bg:#ffffff}', {}, { backgroundColor: '#1f2937' })).toEqual({})
  })
})

describe('the kind of an image', () => {
  const bytes = (...values: number[]) => new Uint8Array(values)
  it('is read from its first bytes', () => {
    expect(imageKind(bytes(0x89, 0x50, 0x4e, 0x47, 0, 0))).toBe('png')
    expect(imageKind(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg')
    expect(imageKind(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))).toBe('webp')
    expect(imageKind(bytes(0, 0, 1, 0, 1, 0))).toBe('ico')
    expect(imageKind(new TextEncoder().encode('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe('svg')
    expect(imageKind(new TextEncoder().encode('<html><body>Not found</body></html>'))).toBeUndefined()
  })
})
