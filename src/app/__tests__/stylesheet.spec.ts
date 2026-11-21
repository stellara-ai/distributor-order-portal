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
