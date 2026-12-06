import type { Directive } from 'vue'

/**
 * `v-top-bar` on the one top bar of a screen (owner, 2026-12-06): marks it `data-under` while
 * something has scrolled under it, the page or a pane that starts at the bar, so a bar the business
 * keeps flat at rest takes its shadow only then (`ui-top-bar` in main.css). It also tells the page its
 * height (`--top-bar-height`), so what is pinned under it and what is scrolled into view stop below it.
 */
interface Watching {
  stop: () => void
}
const watching = new WeakMap<HTMLElement, Watching>()
const root = () => document.documentElement

function watch(bar: HTMLElement): Watching {
  let pane: HTMLElement | undefined
  let frame = 0

  const edge = () => bar.getBoundingClientRect().bottom
  /** A pane counts once it starts at the bar or under it, and reaches past it. */
  const beneath = (box: HTMLElement) => {
    const { top, bottom } = box.getBoundingClientRect()
    return top < edge() && bottom > edge()
  }
  function check() {
    frame = 0
    const under = window.scrollY > 0 || (pane !== undefined && pane.isConnected && pane.scrollTop > 0 && beneath(pane))
    bar.toggleAttribute('data-under', under)
  }
  function scrolled(event: Event) {
    const box = event.target
    if (box instanceof HTMLElement && box !== bar && (box.scrollTop > 0 || box === pane) && beneath(box)) pane = box
    if (!frame) frame = requestAnimationFrame(check)
  }
  const sized = new ResizeObserver(() => root().style.setProperty('--top-bar-height', `${bar.offsetHeight}px`))
  sized.observe(bar)
  document.addEventListener('scroll', scrolled, { capture: true, passive: true })
  frame = requestAnimationFrame(check)

  return {
    stop() {
      sized.disconnect()
      document.removeEventListener('scroll', scrolled, { capture: true })
      if (frame) cancelAnimationFrame(frame)
    },
  }
}

export const vTopBar: Directive<HTMLElement> = {
  mounted(bar) {
    watching.set(bar, watch(bar))
  },
  unmounted(bar) {
    watching.get(bar)?.stop()
    watching.delete(bar)
  },
}
