import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

// Class names the stylesheet defines itself must not start like a Tailwind utility.
// `order-last` once did: Tailwind's own `order-last` moved the Last column to the end of every row.
const tailwindPrefixes = [
  'order-', 'row-', 'col-', 'grid-', 'flex-', 'list-', 'text-', 'bg-', 'border-', 'font-', 'gap-', 'place-',
  'justify-', 'items-', 'content-', 'self-', 'inset-', 'top-', 'bottom-', 'left-', 'right-', 'z-', 'w-', 'h-',
  'size-', 'min-', 'max-', 'p-', 'px-', 'py-', 'm-', 'mx-', 'my-', 'space-', 'divide-', 'ring-', 'shadow-',
  'rounded-', 'opacity-', 'transition-', 'duration-', 'ease-', 'scale-', 'translate-', 'rotate-', 'overflow-',
  'whitespace-', 'break-', 'truncate', 'sr-', 'hidden', 'block', 'inline', 'table', 'contents', 'static',
  'fixed', 'absolute', 'relative', 'sticky', 'visible', 'invisible', 'outline-', 'leading-', 'tracking-',
]

describe('the stylesheet', () => {
  it('names its own classes so that none can collide with a Tailwind utility', () => {
    const css = readFileSync(new URL('../../assets/main.css', import.meta.url), 'utf8')
    const own = [...css.matchAll(/^\s*(?:[^{}]*\s)?\.([a-z][\w-]*)\s*[{,]/gm)].map((match) => match[1] as string)
    expect(own.length).toBeGreaterThan(0)
    const colliding = own.filter((name) => tailwindPrefixes.some((prefix) => name === prefix || name.startsWith(prefix)))
    expect(colliding).toEqual([])
  })
})

describe('the colours of a control', () => {
  const css = readFileSync(new URL('../../assets/main.css', import.meta.url), 'utf8')

  /** A theme's colours: the light ones, with the theme's own over them. */
  function theme(name: 'light' | 'dark' | 'contrast') {
    const block = (start: string) => css.slice(css.indexOf(start), css.indexOf('\n}', css.indexOf(start)))
    const read = (text: string) => Object.fromEntries([...text.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
    return { ...read(block('@theme {')), ...(name === 'light' ? {} : read(block(`:root[data-theme="${name}"]`))) }
  }

  function luminance(hex: string) {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }

  function contrast(one: string, other: string) {
    const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a) as [number, number]
    return (light + 0.05) / (dark + 0.05)
  }

  it.each(['light', 'dark', 'contrast'] as const)('show its border in glare, at 3:1 or better, in the %s appearance', (name) => {
    const colours = theme(name)
    expect(contrast(colours.edge as string, colours.ground as string)).toBeGreaterThanOrEqual(3)
    expect(contrast(colours.edge as string, colours.well as string)).toBeGreaterThanOrEqual(3)
  })

  it.each(['light', 'dark', 'contrast'] as const)('tell its fill from the row, hovered or not, with its text readable, in the %s appearance', (name) => {
    const colours = theme(name)
    expect(contrast(colours.tap as string, colours.ground as string)).toBeGreaterThanOrEqual(1.2)
    expect(contrast(colours.tap as string, colours.well as string)).toBeGreaterThanOrEqual(1.15)
    expect(contrast(colours.ink as string, colours.tap as string)).toBeGreaterThanOrEqual(7)
  })

  it.each(['light', 'dark'] as const)('tell a plus or minus from the row by its fill, with its sign readable, in the %s appearance', (name) => {
    const colours = theme(name)
    expect(contrast(colours.key as string, colours.ground as string)).toBeGreaterThanOrEqual(1.12)
    expect(contrast(colours.ink as string, colours.key as string)).toBeGreaterThanOrEqual(7)
  })

  it('draw the line of a plus or minus in high contrast', () => {
    const colours = theme('contrast')
    expect(contrast(colours['key-edge'] as string, colours.ground as string)).toBeGreaterThanOrEqual(3)
    expect(contrast(colours['key-edge'] as string, colours.well as string)).toBeGreaterThanOrEqual(3)
  })

  it.each(['light', 'dark', 'contrast'] as const)('keep every flag of an order readable in the %s appearance', (name) => {
    const colours = theme(name)
    const least = name === 'contrast' ? 7 : 4.5
    const flags = ['new', 'ok', 'problem', 'waiting', 'by-office']
    expect(flags.filter((flag) => contrast(colours[flag] as string, colours[`${flag}-tint`] as string) < least)).toEqual([])
  })
})
