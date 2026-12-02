import { describe, expect, it } from 'vitest'

import { touchedSince } from '../appUpdate'

describe('whether a new version may take over at once', () => {
  it('may before the person touches anything', () => {
    expect(touchedSince(undefined, undefined)).toBe(false)
  })

  it('waits for Reload once they have touched the app', () => {
    expect(touchedSince(1000, undefined)).toBe(true)
  })

  it('may again when they come back after a while, until they touch it', () => {
    expect(touchedSince(1000, 5000)).toBe(false)
    expect(touchedSince(6000, 5000)).toBe(true)
  })
})
