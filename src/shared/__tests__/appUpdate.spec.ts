import { describe, expect, it } from 'vitest'

import { touchedSince } from '../appUpdate'

describe('whether a new version may take over at once', () => {
  it('may before the person types anything', () => {
    expect(touchedSince(undefined, undefined)).toBe(false)
  })

  it('waits once they have typed in a field', () => {
    expect(touchedSince(1000, undefined)).toBe(true)
  })

  it('may again after the screen changes or they come back, until they type again', () => {
    expect(touchedSince(1000, 5000)).toBe(false)
    expect(touchedSince(6000, 5000)).toBe(true)
  })
})
