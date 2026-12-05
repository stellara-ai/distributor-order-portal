import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'vitest'

import { looks } from '@/shared/looks'
import { appearances, looksCss, readTokens } from '@/shared/looks/tokens'
import { neutralRoles } from '@core/neutrals'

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

})

describe('a look', () => {
  const named = (pattern: RegExp) => new Set([...css.matchAll(pattern)].map((match) => match[1] as string))

  it('gives every color, corner and font the stylesheet reads from it, in light', () => {
    const light = new Set((looks.base?.light ?? []).map((token) => `${token.group}-${token.name}`))
    expect([...named(/var\(--look-([\w-]+)\)/g)].filter((name) => !light.has(name))).toEqual([])
  })

  it('gives dark and high contrast only colors light also has', () => {
    const light = new Set((looks.base?.light ?? []).map((token) => `${token.group}.${token.name}`))
    for (const appearance of appearances) expect((looks.base?.[appearance] ?? []).filter((token) => !light.has(`${token.group}.${token.name}`))).toEqual([])
  })

  it('lets a business tint every grey the stylesheet reads, and no other', () => {
    expect([...named(/var\(--business-grey-([\w-]+?)(?:-dark)?,/g)].filter((role) => !(neutralRoles as readonly string[]).includes(role))).toEqual([])
  })

  it('reads a color as Figma exports it, and refuses what the app cannot use', () => {
    const tokens = readTokens(
      {
        color: { well: { $type: 'color', $value: { colorSpace: 'srgb', components: [0.93, 0.93, 0.95], alpha: 0.5, hex: '#EEEEF1' } } },
        radius: { lg: { $type: 'dimension', $value: 8 }, xl: { $type: 'dimension', $value: { value: 0.75, unit: 'rem' } } },
        font: { sans: { $type: 'fontFamily', $value: ['Inter', 'sans-serif'] } },
      },
      'test',
    )
    expect(tokens).toEqual([
      { group: 'color', name: 'well', css: '#eeeef180' },
      { group: 'radius', name: 'lg', css: '8px' },
      { group: 'radius', name: 'xl', css: '0.75rem' },
      { group: 'font', name: 'sans', css: '"Inter", sans-serif' },
    ])
    expect(() => readTokens({ spacing: { sm: { $value: 4 } } }, 'test')).toThrow(/unknown group "spacing"/)
    expect(() => readTokens({ color: { Well: { $value: '#ffffff' } } }, 'test')).toThrow(/color.Well/)
    expect(() => readTokens({ color: { well: { $value: 'red' } } }, 'test')).toThrow(/color.well/)
  })

  it('puts the base look on the page and any other under its name, each appearance in its own block', () => {
    const one = [{ group: 'color', name: 'well', css: '#eeeef1' }]
    expect(looksCss({ base: { light: one, dark: one }, cream: { light: one } })).toBe(
      ':root {\n  --look-color-well: #eeeef1;\n}\n\n:root[data-theme="dark"] {\n  --look-color-well: #eeeef1;\n}\n\n:root[data-look="cream"] {\n  --look-color-well: #eeeef1;\n}\n',
    )
  })
})
