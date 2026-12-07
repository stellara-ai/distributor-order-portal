import { describe, expect, it } from 'vitest'

import { addToBar, BAR_SIZE, DEFAULT_BAR, removeFromBar, rowViews, shownBar, swapOnBar } from '../viewBar.ts'

const a = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a10'
const b = '7b0c0b8e-6a59-4c51-9b8b-1f0e8f8f2a11'

describe('the bar shown', () => {
  it('is the three built in for a person who never changed it', () => {
    expect(shownBar(null, [])).toEqual(['ready', 'needsLook', 'confirmed'])
    expect(DEFAULT_BAR).toHaveLength(3)
  })

  it('keeps Unpaid, built in but not on a new bar, where the person put it', () => {
    expect(shownBar(['unpaid', 'ready'], [])).toEqual(['unpaid', 'ready'])
    expect(DEFAULT_BAR).not.toContain('unpaid')
  })

  it('keeps the person\'s order, and an empty bar', () => {
    expect(shownBar([a, 'confirmed'], [a])).toEqual([a, 'confirmed'])
    expect(shownBar([], [a])).toEqual([])
  })

  it('leaves out a saved view that is gone, and anything past the limit', () => {
    expect(shownBar([a, b, 'ready'], [b])).toEqual([b, 'ready'])
    expect(shownBar(['ready', 'needsLook', 'confirmed', a, b, 'x'], [a, b, 'x'])).toHaveLength(BAR_SIZE)
  })
})

describe('changing the bar', () => {
  it('adds at the end, and not past the limit', () => {
    expect(addToBar(['ready'], a)).toEqual(['ready', a])
    expect(addToBar(['ready', a], a)).toEqual(['ready', a])
    expect(addToBar(['ready', 'needsLook', 'confirmed', a, b], 'x')).toBeUndefined()
  })

  it('swaps a view into the place of another', () => {
    expect(swapOnBar(['ready', 'needsLook', 'confirmed'], 'needsLook', a)).toEqual(['ready', a, 'confirmed'])
  })

  it('takes one off', () => {
    expect(removeFromBar(['ready', a], 'ready')).toEqual([a])
  })
})

describe('the row, as tapped or swiped', () => {
  it('is the bar, then All', () => {
    expect(rowViews(['ready', a], undefined)).toEqual(['ready', a, 'all'])
  })

  it('shows a view opened off the bar after the bar, before All', () => {
    expect(rowViews(['ready'], b)).toEqual(['ready', b, 'all'])
    expect(rowViews(['ready', b], b)).toEqual(['ready', b, 'all'])
    expect(rowViews(['ready'], 'all')).toEqual(['ready', 'all'])
  })
})
