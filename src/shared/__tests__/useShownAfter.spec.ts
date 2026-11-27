import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

import { useShownAfter } from '../useShownAfter'

describe('a loader', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function setup() {
    const busy = ref(false)
    const scope = effectScope()
    const shown = scope.run(() => useShownAfter(busy))!
    return { busy, shown, scope }
  }

  it('never shows for a quick answer', async () => {
    const { busy, shown } = setup()
    busy.value = true
    await nextTick()
    vi.advanceTimersByTime(200)
    busy.value = false
    await nextTick()
    vi.advanceTimersByTime(500)
    expect(shown.value).toBe(false)
  })

  it('shows after a quarter second, and stays at least 400 ms once shown', async () => {
    const { busy, shown } = setup()
    busy.value = true
    await nextTick()
    vi.advanceTimersByTime(250)
    expect(shown.value).toBe(true)
    vi.advanceTimersByTime(50)
    busy.value = false
    await nextTick()
    vi.advanceTimersByTime(300)
    expect(shown.value).toBe(true)
    vi.advanceTimersByTime(50)
    expect(shown.value).toBe(false)
  })
})
