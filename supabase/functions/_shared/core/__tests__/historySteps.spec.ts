import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { eventOfStep, quietSteps, stepAliases } from '../events.ts'

/** Every step the database names: the newest migration that writes private.audit_action_ok. */
function namedSteps(): string[] {
  const folder = new URL('../../../../migrations/', import.meta.url)
  const text =
    readdirSync(folder)
      .filter((file) => file.endsWith('.sql'))
      .sort()
      .map((file) => readFileSync(new URL(file, folder), 'utf8'))
      .filter((sql) => sql.includes('function private.audit_action_ok('))
      .at(-1) ?? ''
  const body = /function private\.audit_action_ok\([\s\S]*?\$\$([\s\S]*?)\$\$/.exec(text)?.[1] ?? ''
  return [...body.replace(/--[^\n]*/g, '').matchAll(/'([a-z_]+)'/g)].map((match) => match[1] as string)
}

describe('every step of the history', () => {
  const steps = namedSteps()

  it('is named by the database', () => {
    expect(steps.length).toBeGreaterThan(60)
    expect(new Set(steps).size).toBe(steps.length)
  })

  it('is an event’s step, or tells no one for a reason', () => {
    const untold = steps.filter((step) => !eventOfStep(step) && !eventOfStep(stepAliases[step] ?? '') && !quietSteps[step])
    expect(untold).toEqual([])
  })

  it('is never both an event’s step and quiet, and names only steps that exist', () => {
    expect(Object.keys(quietSteps).filter((step) => eventOfStep(step) || eventOfStep(stepAliases[step] ?? ''))).toEqual([])
    expect([...Object.keys(quietSteps), ...Object.keys(stepAliases)].filter((step) => !steps.includes(step))).toEqual([])
  })
})
