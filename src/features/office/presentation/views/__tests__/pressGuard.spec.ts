import { afterEach, describe, expect, it, vi } from 'vitest'

import { movedOn, tooSoon } from '../pressGuard'

describe('a press after the screen moves on', () => {
  afterEach(() => vi.useRealTimers())

  it('is ignored for a second, and only after moving on', () => {
    vi.useFakeTimers()
    expect(tooSoon()).toBe(false)
    movedOn()
    expect(tooSoon()).toBe(true)
    vi.advanceTimersByTime(999)
    expect(tooSoon()).toBe(true)
    vi.advanceTimersByTime(1)
    expect(tooSoon()).toBe(false)
  })
})
