// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

import { onUnknownPage, useAppUpdate } from '../appUpdate'

vi.mock('../api/publishedRelease', () => ({ readPublishedRelease: vi.fn(async () => undefined) }))

function started() {
  const needRefresh = ref(false)
  const apply = vi.fn()
  const check = vi.fn(async () => undefined)
  const scope = effectScope()
  scope.run(() => useAppUpdate({ needRefresh, apply, check }))
  return { needRefresh, apply, check, scope }
}

describe('a newer version, once the person is at work', () => {
  afterEach(() => (onUnknownPage.value = false))

  it('waits on any page', async () => {
    const { needRefresh, apply, scope } = started()
    window.dispatchEvent(new Event('pointerdown'))
    needRefresh.value = true
    await nextTick()
    expect(apply).not.toHaveBeenCalled()
    scope.stop()
  })

  it('takes over at once on "Page not found", where a link to a newer page lands', async () => {
    const { needRefresh, apply, check, scope } = started()
    window.dispatchEvent(new Event('pointerdown'))
    onUnknownPage.value = true
    await nextTick()
    expect(check).toHaveBeenCalled()
    needRefresh.value = true
    await nextTick()
    expect(apply).toHaveBeenCalledTimes(1)
    scope.stop()
  })
})
