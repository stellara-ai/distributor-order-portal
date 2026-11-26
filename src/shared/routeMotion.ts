import type { RouteLocationNormalized } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** How deep the screen sits: a list is 0, what it opens is 1, and so on. Going deeper pushes in from the trailing edge; going back pulls it away. */
    depth?: number
    /** Screens under one tab bar: moving between them does not travel, as tabs on a phone do not. */
    tabs?: string
  }
}

/** How one screen gives way to the next. */
export type RouteMotion = 'ui-route-none' | 'ui-phone-push-forward' | 'ui-phone-push-back' | 'ui-route-slide'

/**
 * The motion between two screens, as a phone's own apps move: tabs change in place, a screen
 * opened from a list arrives from the side and leaves the same way, and anything else slides in
 * a little. The app turns it off where the device asks for less motion.
 */
export function motionBetween(to: Pick<RouteLocationNormalized, 'meta'>, from: Pick<RouteLocationNormalized, 'meta'>): RouteMotion {
  if (to.meta.tabs !== undefined && to.meta.tabs === from.meta.tabs) return 'ui-route-none'
  const [deeper, shallower] = [to.meta.depth, from.meta.depth]
  if (deeper !== undefined && shallower !== undefined && deeper !== shallower) return deeper > shallower ? 'ui-phone-push-forward' : 'ui-phone-push-back'
  return 'ui-route-slide'
}
