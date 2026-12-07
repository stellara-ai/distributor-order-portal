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
  // A fold slides open (FoldPanel): until it has grown there is nothing below to scroll to.
  await grown(panel)
  if (panel.closest('.ui-fold:not([data-open])')) return
  const scroller = scrollerOf(panel)
  // When the page itself scrolls, the bar fixed at its foot (`--bottom-chrome`) hides what is under it.
  const chrome = scroller ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-chrome')) || 0
  const bottom = Math.min(scroller ? scroller.getBoundingClientRect().bottom : Infinity, (window.visualViewport?.height ?? window.innerHeight) - chrome)
  // Its full height, so a section still growing open is measured as it will be.
  if (panel.getBoundingClientRect().top + panel.scrollHeight <= bottom) return
  heading.scrollIntoView({ block: 'start', behavior: stillMotion() ? 'auto' : 'smooth' })
}

const stillMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Waits for the fold around it to finish sliding open; at once when there is none, or under reduced motion. */
function grown(panel: HTMLElement): Promise<void> {
  const fold = panel.closest<HTMLElement>('.ui-fold')
  if (!fold || fold.hasAttribute('data-settled') || stillMotion()) return Promise.resolve()
  const wait = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--motion-fold')) || 320) + 80
  return new Promise((resolve) => {
    const done = () => {
      fold.removeEventListener('transitionend', ended)
      clearTimeout(timer)
      resolve()
    }
    const ended = (event: TransitionEvent) => {
      if (event.target === fold && event.propertyName === 'grid-template-rows') done()
    }
    const timer = setTimeout(done, wait)
    fold.addEventListener('transitionend', ended)
  })
}

/** The nearest box around it that scrolls; none when the page itself does. */
function scrollerOf(element: HTMLElement): HTMLElement | undefined {
  for (let box = element.parentElement; box; box = box.parentElement) {
    const { overflowY } = getComputedStyle(box)
    if ((overflowY === 'auto' || overflowY === 'scroll') && box.scrollHeight > box.clientHeight) return box
  }
  return undefined
}
