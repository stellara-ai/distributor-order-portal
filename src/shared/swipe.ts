import { onScopeDispose, type Ref, watch } from 'vue'

/**
 * Swiping sideways between items shown one at a time (the office's next and previous order): left
 * for the next, right for the previous, with buttons on screen doing the same. Touch and pen only;
 * a mouse clicks the buttons. The element follows the finger one to one and, let go, moves on when
 * it went a quarter of its width or was flicked, else springs back (Vaul's and Emil Kowalski's
 * values). A swipe never starts at a screen edge, where the phone's own back gesture lives, nor on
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
const SPRING_BACK = 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1)'

export function useSwipeNav(
  target: Readonly<Ref<HTMLElement | null | undefined>>,
  options: { next: () => void; previous: () => void; canNext: () => boolean; canPrevious: () => boolean },
): void {
  let start: { x: number; y: number; at: number; id: number } | undefined
  let dragging = false
  let swiped = false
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
    if (event.pointerType === 'mouse' || !event.isPrimary) return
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
    const outcome = swipeOutcome({ dx: event.clientX - began.x, width: element.clientWidth, ms: event.timeStamp - began.at })
    if (outcome === 'next' && options.canNext()) {
      settle(element, false)
      options.next()
    } else if (outcome === 'previous' && options.canPrevious()) {
      settle(element, false)
      options.previous()
    } else settle(element, true)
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
