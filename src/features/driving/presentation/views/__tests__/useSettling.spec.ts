import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'

import { SETTLE_MS, useSettling } from '../useSettling'

describe('a row just ticked', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('stays where it was for a second, and another tap in that second makes both wait', () => {
    const scope = effectScope()
    const settling = scope.run(() => useSettling())
    if (!settling) throw new Error('no scope')
    settling.hold('bananas')
    vi.advanceTimersByTime(SETTLE_MS - 100)
    settling.hold('tomatoes')
    vi.advanceTimersByTime(SETTLE_MS - 100)
    expect([...settling.held.value]).toEqual(['bananas', 'tomatoes'])
    vi.advanceTimersByTime(100)
    expect(settling.held.value.size).toBe(0)
    scope.stop()
  })
})
