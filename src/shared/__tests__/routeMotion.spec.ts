import { describe, expect, it } from 'vitest'

import { motionBetween } from '../routeMotion'

const at = (meta: Record<string, unknown>) => ({ meta })

describe('how one screen gives way to the next', () => {
  it('pushes in going deeper, and pulls away going back', () => {
    expect(motionBetween(at({ depth: 1 }), at({ depth: 0 }))).toBe('ui-phone-push-forward')
    expect(motionBetween(at({ depth: 0 }), at({ depth: 1 }))).toBe('ui-phone-push-back')
    expect(motionBetween(at({ depth: 2 }), at({ depth: 1 }))).toBe('ui-phone-push-forward')
  })

  it('changes tabs in place', () => {
    expect(motionBetween(at({ tabs: 'drive', depth: 0 }), at({ tabs: 'drive', depth: 0 }))).toBe('ui-route-none')
  })

  it('slides a little between anything else', () => {
    expect(motionBetween(at({}), at({ depth: 1 }))).toBe('ui-route-slide')
    expect(motionBetween(at({ depth: 0 }), at({ depth: 0 }))).toBe('ui-route-slide')
    expect(motionBetween(at({ tabs: 'order' }), at({ tabs: 'drive' }))).toBe('ui-route-slide')
  })
})
