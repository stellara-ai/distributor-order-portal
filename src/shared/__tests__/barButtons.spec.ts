import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/** Every source file of the app's screens. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sources(path)
    return /\.(vue|ts)$/.test(name) ? [path] : []
  })
}
const files = sources(join(__dirname, '..', '..')).map((path) => ({ path, text: readFileSync(path, 'utf8') }))

// Buttons in a bar take the bar's text color, worked out for each business's colors, from one shared style.
describe('buttons in a bar', () => {
  it('use the shared bar button style, never a press color of their own', () => {
    expect(files.filter((file) => file.text.includes('active:bg-bar-press')).map((file) => file.path)).toEqual([])
  })

  it('never set a text color of their own, which a business’s bar color could hide', () => {
    const own = /ui-bar-button[^'"`]*\b(text-(ink|muted|faint|white|black|brand|brand-text)|hc:text-ink)\b/
    expect(files.filter((file) => own.test(file.text)).map((file) => file.path)).toEqual([])
  })
})
