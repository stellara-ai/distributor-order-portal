import { nextTick, onScopeDispose, type Ref, watch } from 'vue'

/**
 * Swiping sideways between items shown one at a time (the office's next and previous order): left
 * for the next, right for the previous, with buttons on screen doing the same. Touch and pen only;
 * a mouse clicks the buttons. The element follows the finger one to one and, let go, moves on when
 * it went a quarter of its width or was flicked, else springs back (Vaul's and Emil Kowalski's
 * values). Moving on, it keeps going off the screen the way it was thrown, at the finger's speed,
 * and the next one comes in from the other side on Vaul's curve: one motion, as pages turn. The
 * element's parent should clip sideways (`overflow-x-clip`), so nothing scrolls while it is off. A swipe never starts at a screen edge, where the phone's own back gesture lives, nor on
 * a field, a sideways-scrolling area or anything marked `data-no-swipe`. Vertical scrolling always
 * wins: the element takes `touch-action: pan-y`. Under reduced motion it moves on without the
 * follow.
 */

/** Where a swipe may not start, from either edge of the screen. */
export const EDGE_PX = 24
/** How far the finger moves before the swipe decides it is sideways. */
const DECIDE_PX = 10

/** Whether a finished swipe moves on: past a quarter of the width, or a flick. */
export function swipeOutcome({ dx, width, ms }: { dx: number; width: number; ms: number }): 'next' | 'previous' | 'stay' {
  const far = Math.abs(dx) > width * 0.25
  const flick = Math.abs(dx) > 30 && Math.abs(dx) / Math.max(ms, 1) > 0.4
  if (!far && !flick) return 'stay'
  return dx < 0 ? 'next' : 'previous'
}

const blocked = 'input, textarea, select, [contenteditable], [data-no-swipe], .overflow-x-auto, .overflow-x-scroll'
const CURVE = 'cubic-bezier(0.32, 0.72, 0, 1)'
const SPRING_BACK = `transform 200ms ${CURVE}`
/** The next one coming in. */
const ARRIVE_MS = 300

/** How long the rest of the way off the screen takes: at the finger's speed, never slower than it. */
export function leaveMs(remaining: number, speed: number): number {
  return Math.round(Math.min(260, Math.max(120, remaining / Math.max(speed, 1.2))))
}

export function useSwipeNav(
  target: Readonly<Ref<HTMLElement | null | undefined>>,
  /** `next` and `previous` may give a promise (a change of address): the next one arrives once it is shown. */
  options: { next: () => unknown; previous: () => unknown; canNext: () => boolean; canPrevious: () => boolean },
): void {
  let start: { x: number; y: number; at: number; id: number } | undefined
  let dragging = false
  let swiped = false
  /** While one leaves and the next arrives, a new swipe waits. */
  let turning = false
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function place(element: HTMLElement, dx: number) {
    // Past the last one in a direction, it gives a little and no more.
    const open = dx < 0 ? options.canNext() : options.canPrevious()
    element.style.transform = `translateX(${open ? dx : dx * 0.2}px)`
  }

  function settle(element: HTMLElement, animate: boolean) {
    element.style.transition = animate && !still() ? SPRING_BACK : ''
    element.style.transform = ''
  }

  function down(event: PointerEvent) {
    if (event.pointerType === 'mouse' || !event.isPrimary || turning) return
    if (event.clientX < EDGE_PX || event.clientX > window.innerWidth - EDGE_PX) return
    if ((event.target as Element | null)?.closest(blocked)) return
    start = { x: event.clientX, y: event.clientY, at: event.timeStamp, id: event.pointerId }
    dragging = false
  }

  function move(event: PointerEvent) {
    const element = target.value
    if (!start || !element || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!dragging) {
      if (Math.abs(dy) > DECIDE_PX && Math.abs(dy) >= Math.abs(dx)) return void (start = undefined)
      if (Math.abs(dx) < DECIDE_PX || Math.abs(dx) < Math.abs(dy) * 1.2) return
      dragging = true
      // Keeps the finger's moves coming here if it slides off; a finger already gone has nothing to keep.
      if (element.hasPointerCapture?.(event.pointerId) === false) {
        try {
          element.setPointerCapture(event.pointerId)
        } catch {
          // The swipe still works without it.
        }
      }
      element.style.transition = 'none'
    }
    if (!still()) place(element, dx)
  }

  function up(event: PointerEvent) {
    const element = target.value
    if (!start || !element || event.pointerId !== start.id) return
    const began = start
    start = undefined
    if (!dragging) return
    dragging = false
    swiped = true
    const dx = event.clientX - began.x
    const ms = event.timeStamp - began.at
    const outcome = swipeOutcome({ dx, width: element.clientWidth, ms })
    if (outcome === 'next' && options.canNext()) void turn(element, options.next, -1, dx, ms)
    else if (outcome === 'previous' && options.canPrevious()) void turn(element, options.previous, 1, dx, ms)
    else settle(element, true)
  }

  /** The one shown leaves the way it was thrown; the next arrives from the other side. */
  async function turn(element: HTMLElement, go: () => unknown, side: -1 | 1, dx: number, ms: number) {
    if (still()) {
      settle(element, false)
      go()
      return
    }
    turning = true
    const width = element.clientWidth
    const leave = leaveMs(width - Math.abs(dx), Math.abs(dx) / Math.max(ms, 1))
    element.style.transition = `transform ${leave}ms ${CURVE}`
    element.style.transform = `translateX(${side * width}px)`
    await new Promise((done) => setTimeout(done, leave))
    await go()
    await nextTick()
    element.style.transition = 'none'
    element.style.transform = `translateX(${-side * width}px)`
    // The browser takes the starting place before it moves.
    void element.offsetWidth
    element.style.transition = `transform ${ARRIVE_MS}ms ${CURVE}`
    element.style.transform = ''
    await new Promise((done) => setTimeout(done, ARRIVE_MS))
    element.style.transition = ''
    turning = false
  }

  function cancel() {
    if (target.value && dragging) settle(target.value, true)
    start = undefined
    dragging = false
  }

  /** A swipe is not also a tap on what it started on. */
  function click(event: MouseEvent) {
    if (!swiped) return
    swiped = false
    event.stopPropagation()
    event.preventDefault()
  }

  const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel } as const
  watch(
    target,
    (element, _, onCleanup) => {
      if (!element) return
      element.style.touchAction = 'pan-y'
      for (const [name, listener] of Object.entries(listeners)) element.addEventListener(name, listener as EventListener)
      element.addEventListener('click', click, true)
      onCleanup(() => {
        for (const [name, listener] of Object.entries(listeners)) element.removeEventListener(name, listener as EventListener)
        element.removeEventListener('click', click, true)
      })
    },
    { immediate: true },
  )
  onScopeDispose(cancel)
}
