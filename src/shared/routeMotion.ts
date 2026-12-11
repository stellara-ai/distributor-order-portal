import type { RouteLocationNormalized, RouterHistory } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** How deep the screen sits: a list is 0, what it opens is 1, and so on. Going deeper pushes in from the trailing edge; going back pulls it away. */
    depth?: number
    /** Screens under one tab bar: moving between them does not travel, as tabs on a phone do not. */
    tabs?: string
  }
}

/** How one screen gives way to the next. */
export type RouteMotion = 'ui-route-none' | 'ui-phone-push-forward' | 'ui-phone-push-back' | 'ui-route-slide' | 'ui-route-fade'

/**
 * The motion between two screens, as a phone's own apps move: tabs change in place, a screen
 * opened from a list arrives from the side and leaves the same way, and anything else slides in
 * a little. On a desk every change is a short fade in place. The app turns it off where the device asks for less motion.
 */
export function motionBetween(to: Pick<RouteLocationNormalized, 'meta'>, from: Pick<RouteLocationNormalized, 'meta'>, desk = false): RouteMotion {
  if (to.meta.tabs !== undefined && to.meta.tabs === from.meta.tabs) return 'ui-route-none'
  // A desk's screen is a whole window, not a phone's card: it changes in place with a short fade, never travelling sideways (owner, 2026-12-11).
  if (desk) return 'ui-route-fade'
  const [deeper, shallower] = [to.meta.depth, from.meta.depth]
  if (deeper !== undefined && shallower !== undefined && deeper !== shallower) return deeper > shallower ? 'ui-phone-push-forward' : 'ui-phone-push-back'
  return 'ui-route-slide'
}

/** Where a swipe must start to be the phone's own back or forward gesture. */
const EDGE_PX = 30
/** How long after the finger lifts the phone may still be finishing its own swipe. */
const SETTLE_MS = 800

/** The last touch: whether it started at a screen edge, whether it is still down, and when it lifted. */
export interface EdgeTouch {
  fromEdge: boolean
  down: boolean
  liftedAt?: number
}

/**
 * Whether the phone itself already moved the screen, as Safari's swipe from the edge does: then
 * the app shows the screen it lands on as it is, and moves nothing a second time. A back or
 * forward during or just after a swipe from the edge is the phone's.
 */
export function phoneMovedIt(touch: EdgeTouch, now: number): boolean {
  return touch.fromEdge && (touch.down || (touch.liftedAt !== undefined && now - touch.liftedAt < SETTLE_MS))
}

let watching = false
let touch: EdgeTouch = { fromEdge: false, down: false }
let movedByPhone = false

/**
 * Follows touches at the screen's edges and the browser's own back and forward, so a screen change
 * can ask `phoneMoved` whether the phone already moved it. The answer holds for every stage that
 * changes with it, until the next touch, press or key starts something new. Once per page.
 * Back and forward are heard from the router's history, which tells its listeners before the
 * screen changes (a `popstate` listener would hear of it only after).
 */
export function watchPhoneSwipes(target: Window, history: RouterHistory) {
  if (watching) return
  watching = true
  const options = { capture: true, passive: true }
  const fresh = () => (movedByPhone = false)
  target.addEventListener('pointerdown', fresh, options)
  target.addEventListener('keydown', fresh, options)
  target.addEventListener('touchstart', (event) => {
    fresh()
    const x = event.touches[0]?.clientX
    touch = { fromEdge: x !== undefined && (x < EDGE_PX || x > target.innerWidth - EDGE_PX), down: true }
  }, options)
  const lifted = () => (touch = { ...touch, down: false, liftedAt: performance.now() })
  target.addEventListener('touchend', lifted, options)
  target.addEventListener('touchcancel', lifted, options)
  history.listen(() => (movedByPhone = phoneMovedIt(touch, performance.now())))
}

/** Whether the phone moved the screen for the change just made. */
export const phoneMoved = (): boolean => movedByPhone
