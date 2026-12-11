import { describe, expect, it } from 'vitest'

import { motionBetween, phoneMovedIt } from '../routeMotion'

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

  it('on a desk, fades in place instead of travelling, while tabs still change in place', () => {
    expect(motionBetween(at({ depth: 1 }), at({ depth: 0 }), true)).toBe('ui-route-fade')
    expect(motionBetween(at({}), at({ depth: 1 }), true)).toBe('ui-route-fade')
    expect(motionBetween(at({ tabs: 'order', depth: 0 }), at({ tabs: 'order', depth: 0 }), true)).toBe('ui-route-none')
  })

  it('slides a little between anything else', () => {
    expect(motionBetween(at({}), at({ depth: 1 }))).toBe('ui-route-slide')
    expect(motionBetween(at({ depth: 0 }), at({ depth: 0 }))).toBe('ui-route-slide')
    expect(motionBetween(at({ tabs: 'order' }), at({ tabs: 'drive' }))).toBe('ui-route-slide')
  })
})

describe('a swipe the phone has already animated', () => {
  const edge = { fromEdge: true, down: false, liftedAt: 1000 }

  it('is the phone’s during or just after a swipe from the edge', () => {
    expect(phoneMovedIt({ fromEdge: true, down: true }, 5000)).toBe(true)
    expect(phoneMovedIt(edge, 1500)).toBe(true)
  })

  it('is the app’s after a tap away from the edge, or long after the swipe', () => {
    expect(phoneMovedIt({ fromEdge: false, down: false, liftedAt: 1000 }, 1100)).toBe(false)
    expect(phoneMovedIt(edge, 3000)).toBe(false)
  })
})
