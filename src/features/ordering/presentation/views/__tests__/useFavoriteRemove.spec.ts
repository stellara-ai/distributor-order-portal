import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'

import { useFavoriteRemove } from '../useFavoriteRemove'
import { UNDO_MS } from '../useRemoveLine'

function setup() {
  const commit = vi.fn()
  const scope = effectScope()
  const remover = scope.run(() => useFavoriteRemove(commit)) as ReturnType<typeof useFavoriteRemove>
  return { commit, remover, scope }
}

describe('taking a favorite out with Undo', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('waits with Undo, then removes it', () => {
    const { commit, remover } = setup()
    remover.remove('friday', 'Friday order')
    expect(remover.waiting.value).toEqual({ id: 'friday', name: 'Friday order' })
    vi.advanceTimersByTime(UNDO_MS - 1)
    expect(commit).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(commit).toHaveBeenCalledExactlyOnceWith('friday')
    expect(remover.waiting.value).toBeUndefined()
  })

  it('keeps it when Undo is pressed', () => {
    const { commit, remover } = setup()
    remover.remove('friday', 'Friday order')
    remover.undo()
    vi.advanceTimersByTime(UNDO_MS * 2)
    expect(commit).not.toHaveBeenCalled()
    expect(remover.waiting.value).toBeUndefined()
  })

  it('removes the one waiting at once when another is taken out', () => {
    const { commit, remover } = setup()
    remover.remove('friday', 'Friday order')
    remover.remove('monday', 'Monday order')
    expect(commit).toHaveBeenCalledExactlyOnceWith('friday')
    expect(remover.waiting.value?.id).toBe('monday')
  })

  it('removes the one waiting when the screen is left', () => {
    const { commit, remover, scope } = setup()
    remover.remove('friday', 'Friday order')
    scope.stop()
    expect(commit).toHaveBeenCalledExactlyOnceWith('friday')
    vi.advanceTimersByTime(UNDO_MS)
    expect(commit).toHaveBeenCalledTimes(1)
  })
})
