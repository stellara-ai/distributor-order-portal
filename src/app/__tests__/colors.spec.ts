import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'vitest'

import { DARK_GREYS, LIGHT_GREYS } from '@core/neutrals'

/*
 * One place for colors (owner, 2026-12-05): every color on screen is a role named in
 * `src/assets/main.css`, so a business's brand and a new look reach all of it. A screen never
 * names a color itself: no Tailwind palette class (`bg-white`, `text-neutral-500`), no color in
 * brackets (`bg-[#1d1d1f]`). Lint says the same for templates; this also reads scripts and styles.
 */
const src = new URL('../../', import.meta.url).pathname
const css = readFileSync(join(src, 'assets/main.css'), 'utf8')

/** Outside the theme on purpose: the prototype's own switcher (FA-EX-003). */
const allowed = [/^prototype\//, /^features\/[^/]+\/prototype\//]

function files(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : files(path)
    return /\.(vue|ts|css)$/.test(name) ? [path] : []
  })
}

const PALETTE = /(?:^|[\s"'`:])(?:bg|text|border|ring|fill|stroke|outline|divide|from|via|to|decoration|caret|accent|placeholder)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})(?:\/\d+)?\b/
const BRACKETED = /-\[(?:#[0-9a-f]{3,8}|rgba?\(|hsla?\(|oklch\()/i

describe('colors on screen', () => {
  const screens = files(src).filter((path) => !path.endsWith('assets/main.css') && !allowed.some((rule) => rule.test(relative(src, path))))

  it('come only from the theme’s roles, never a palette class or a color in brackets', () => {
    const named = screens.flatMap((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .flatMap((line, at) => (PALETTE.test(line) || BRACKETED.test(line) ? [`${relative(src, path)}:${at + 1}`] : [])),
    )
    expect(named).toEqual([])
  })

  it('give the stylesheet the same default greys the brand tints', () => {
    const block = (start: string) => css.slice(css.indexOf(start), css.indexOf('\n}', css.indexOf(start)))
    const fallbacks = (text: string, suffix: string) =>
      Object.fromEntries([...text.matchAll(new RegExp(`--color-([\\w-]+):\\s*var\\(--business-grey-[\\w-]+${suffix},\\s*(#[0-9a-f]{6})\\)`, 'g'))].map((m) => [m[1], m[2]]))
    const light = { ...fallbacks(block('@theme {'), ''), ground: /--color-ground: var\(--business-ground, var\(--business-grey-ground, (#[0-9a-f]{6})\)\)/.exec(css)?.[1] }
    const dark = fallbacks(block(':root[data-theme="dark"]'), '-dark')
    const expected = (greys: typeof LIGHT_GREYS) => Object.fromEntries(Object.entries(greys).filter(([, base]) => !['#ffffff', '#000000'].includes(base.hex)).map(([role, base]) => [role, base.hex]))
    expect(light).toEqual(expected(LIGHT_GREYS))
    expect(dark).toEqual(expected(DARK_GREYS))
  })
})
