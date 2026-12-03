import { describe, expect, it } from 'vitest'

import { mustReload } from '../appRelease'
import { touchedSince } from '../appUpdate'

describe('whether a new version may take over at once', () => {
  it('may before the person taps or types anything', () => {
    expect(touchedSince(undefined, undefined)).toBe(false)
  })

  it('waits once they have tapped or typed', () => {
    expect(touchedSince(1000, undefined)).toBe(true)
  })

  it('may again once they come back after a while, until they tap or type again', () => {
    expect(touchedSince(1000, 5000)).toBe(false)
    expect(touchedSince(6000, 5000)).toBe(true)
  })
})

describe('whether this copy must reload before saving', () => {
  it('must once the site publishes a newer release', () => {
    expect(mustReload(1, { release: 2 })).toBe(true)
  })

  it('need not for the same or an older one', () => {
    expect(mustReload(2, { release: 2 })).toBe(false)
    expect(mustReload(2, { release: 1 })).toBe(false)
  })

  it('need not when the answer cannot be read (the dev server, a page instead)', () => {
    expect(mustReload(1, '<!doctype html>')).toBe(false)
    expect(mustReload(1, { release: 'two' })).toBe(false)
  })
})
