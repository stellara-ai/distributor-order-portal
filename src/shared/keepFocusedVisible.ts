import { onScopeDispose } from 'vue'

/** Text the person types into. Radios, boxes and buttons raise no keyboard. */
export const TYPED = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]), textarea, [contenteditable=""], [contenteditable="true"]'

/** Room kept between the field and the edge of what is visible, so its label and a line around it show too. */
const MARGIN = 12

/** A field's box, from the top of the page's layout. */
interface Box {
  top: number
  bottom: number
}

/** The part of the page the person can see: below the top of the layout by `top`, as tall as `height`. */
interface Visible {
  top: number
  height: number
}

/** True when the field is behind the keyboard, or above what is visible. */
export function isHidden(field: Box, visible: Visible): boolean {
  return field.bottom > visible.top + visible.height - MARGIN || field.top < visible.top + MARGIN
}

/**
 * Keeps the field being typed into in view on a touch device. On iPhone the keyboard covers the
 * page instead of shrinking it, so a field low on the page would type out of sight. Measured
 * against `visualViewport`, the part of the page the keyboard leaves. Installed once, by the app.
 * A search drawer or a bar anchored to the keyboard places its own field: it carries
 * `data-keyboard="own"` and is left alone.
 */
export function useKeepFocusedVisible(view: Window = window): void {
  const visible = view.visualViewport
  if (!visible || !view.matchMedia?.('(pointer: coarse)').matches) return
  let frame = 0

  function check() {
    view.cancelAnimationFrame(frame)
    frame = view.requestAnimationFrame(() => {
      const field = view.document.activeElement
      if (!(field instanceof HTMLElement) || !field.matches(TYPED) || field.closest('[data-keyboard="own"]')) return
      if (isHidden(field.getBoundingClientRect(), { top: visible!.offsetTop, height: visible!.height })) field.scrollIntoView({ block: 'center' })
    })
  }

  // The keyboard opens after the field is focused, and resizes what is visible as it does.
  view.document.addEventListener('focusin', check)
  visible.addEventListener('resize', check)
  onScopeDispose(() => {
    view.cancelAnimationFrame(frame)
    view.document.removeEventListener('focusin', check)
    visible.removeEventListener('resize', check)
  })
}
