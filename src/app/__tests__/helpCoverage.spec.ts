import { existsSync, readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

// The app is AI-first: every use case needs a help page with its tool section (docs/help/README.md).
// Pages still waiting may only fall. Lower this number as each page is written; never raise it.
const MOST_WAITING = 72

const root = new URL('../../../', import.meta.url)
const helpDir = new URL('docs/help/', root)

function registeredUseCases(): Map<string, string> {
  const found = new Map<string, string>()
  const functionsDir = new URL('supabase/functions/', root)
  for (const name of readdirSync(functionsDir)) {
    const index = new URL(`${name}/index.ts`, functionsDir)
    if (!existsSync(index)) continue
    const source = readFileSync(index, 'utf8')
    const start = source.indexOf('serveUseCases(')
    if (start < 0) continue
    const body = source.slice(start, source.indexOf('\n})', start))
    for (const match of body.matchAll(/^ {2}([a-zA-Z]+): /gm)) found.set(match[1]!, name)
  }
  return found
}

type Row = { useCase: string; fn: string; page: string }

function coverageRows(): Row[] {
  const readme = readFileSync(new URL('README.md', helpDir), 'utf8')
  const section = readme.slice(readme.indexOf('## Coverage of the whole app'))
  return [...section.matchAll(/^\| `([a-zA-Z]+)` \| ([a-z-]+) \| (.+) \|$/gm)].map((m) => ({
    useCase: m[1]!,
    fn: m[2]!,
    page: m[3]!,
  }))
}

describe('help coverage', () => {
  const useCases = registeredUseCases()
  const rows = coverageRows()

  it('finds the use cases the server offers', () => {
    expect(useCases.size).toBeGreaterThan(50)
  })

  it('lists every use case once, under the function that serves it', () => {
    const listed = new Map(rows.map((r) => [r.useCase, r.fn]))
    expect(rows.length).toBe(listed.size)
    expect(Object.fromEntries(listed)).toEqual(Object.fromEntries(useCases))
  })

  it('links only pages that exist, name their use case and have a tool section', () => {
    const faults = rows
      .filter((r) => !r.page.startsWith('waiting:'))
      .flatMap((row) => {
        const file = /\(([a-z0-9-]+\.md)\)/.exec(row.page)?.[1]
        if (!file || !existsSync(new URL(file, helpDir))) return [`${row.useCase}: no page ${row.page}`]
        const page = readFileSync(new URL(file, helpDir), 'utf8')
        return [
          ...(page.includes(`\`${row.useCase}\``) ? [] : [`${file} does not name ${row.useCase}`]),
          ...(/^## Tools? for agents/m.test(page) ? [] : [`${file} has no tool section`]),
        ]
      })
    expect(faults).toEqual([])
  })

  it('never has more use cases waiting for a page than before', () => {
    expect(rows.filter((r) => r.page.startsWith('waiting:')).length).toBeLessThanOrEqual(MOST_WAITING)
  })
})
