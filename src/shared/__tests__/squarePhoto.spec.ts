import { describe, expect, it } from 'vitest'

import { squareCrop } from '../squarePhoto'

describe('the square a photo is cut to', () => {
  it('takes the middle of a wide picture', () => {
    expect(squareCrop(4032, 3024)).toEqual({ x: 504, y: 0, side: 3024 })
  })

  it('takes the middle of a tall picture', () => {
    expect(squareCrop(1080, 1920)).toEqual({ x: 0, y: 420, side: 1080 })
  })

  it('keeps a square picture whole', () => {
    expect(squareCrop(1024, 1024)).toEqual({ x: 0, y: 0, side: 1024 })
  })
})
