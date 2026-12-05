import { nextTick } from 'vue'

/**
 * A section that opens in place (More filters, a delivery's choices, a group of permissions) and
 * would open out of sight, under the bottom of what scrolls or a bar fixed there, is brought into
 * view: its heading scrolls to the top of what scrolls, so what opened is right there (owner,
 * 2026-12-04). One already in view does not move. Gently, or at once when the device asks for
 * reduced motion. Call it as the section opens, with its heading and the part that opened.
 */
export async function revealOpened(heading: HTMLElement | null | undefined, opened: () => HTMLElement | null | undefined): Promise<void> {
  await nextTick()
  const panel = opened()
  if (!heading || !panel) return
  const scroller = scrollerOf(panel)
  // When the page itself scrolls, the bar fixed at its foot (`--bottom-chrome`) hides what is under it.
  const chrome = scroller ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-chrome')) || 0
  const bottom = Math.min(scroller ? scroller.getBoundingClientRect().bottom : Infinity, (window.visualViewport?.height ?? window.innerHeight) - chrome)
  // Its full height, so a section still growing open is measured as it will be.
  if (panel.getBoundingClientRect().top + panel.scrollHeight <= bottom) return
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  heading.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
}

/** The nearest box around it that scrolls; none when the page itself does. */
function scrollerOf(element: HTMLElement): HTMLElement | undefined {
  for (let box = element.parentElement; box; box = box.parentElement) {
    const { overflowY } = getComputedStyle(box)
    if ((overflowY === 'auto' || overflowY === 'scroll') && box.scrollHeight > box.clientHeight) return box
  }
  return undefined
}
