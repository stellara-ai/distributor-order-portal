import { describe, expect, it } from 'vitest'

import { hasSolidBackground, letsThrough } from '../imageTransparency'

describe('a logo’s background', () => {
  it('lets the screen through where any pixel is see-through', () => {
    expect(letsThrough(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 0]))).toBe(true)
    expect(letsThrough(new Uint8ClampedArray([255, 255, 255, 255, 10, 20, 30, 255]))).toBe(false)
  })

  it('takes a JPG as solid, since it cannot be see-through', async () => {
    await expect(hasSolidBackground(new File([new Uint8Array([0xff, 0xd8])], 'logo.jpg', { type: 'image/jpeg' }))).resolves.toBe(true)
  })
})
