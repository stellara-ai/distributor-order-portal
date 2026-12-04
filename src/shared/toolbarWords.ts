import { onBeforeUnmount, onMounted, type Ref } from 'vue'

/**
 * Keeps the words under a toolbar's icons only while every button fits with them. On a small phone
 * with large text they would push the last buttons off the screen; there the row is marked
 * `data-crowded` and the buttons are icons alone, each still named for screen readers. Measured
 * with the words on, in the same frame, so nothing flickers; again when the row's width or its
 * buttons change, as they do from one order to the next.
 */
export function useToolbarWords(row: Ref<HTMLElement | null | undefined>): void {
  let frame: number | undefined
  let resized: ResizeObserver | undefined
  let changed: MutationObserver | undefined

  function measure() {
    frame = undefined
    const element = row.value
    if (!element) return
    element.removeAttribute('data-crowded')
    if (element.scrollWidth > element.clientWidth + 1) element.setAttribute('data-crowded', '')
  }
  function schedule() {
    frame ??= requestAnimationFrame(measure)
  }

  onMounted(() => {
    const element = row.value
    if (!element) return
    resized = new ResizeObserver(schedule)
    resized.observe(element)
    changed = new MutationObserver(schedule)
    changed.observe(element, { childList: true, subtree: true, attributeFilter: ['data-word'] })
    schedule()
  })
  onBeforeUnmount(() => {
    resized?.disconnect()
    changed?.disconnect()
    if (frame !== undefined) cancelAnimationFrame(frame)
  })
}
