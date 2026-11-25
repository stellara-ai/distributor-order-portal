/** How long a scroll bar stays after the last movement. */
const LINGER_MS = 900

/**
 * Marks what is being scrolled with `data-scrolling`, and takes the mark away a moment
 * after it stops. The stylesheet shows a scroll bar only while it is there (`assets/main.css`).
 */
export function markScrolling(page: Document): void {
  const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>()
  page.addEventListener(
    'scroll',
    (event) => {
      // The page's own scrolling is reported by the document.
      const scroller = event.target === page ? page.documentElement : (event.target as Element)
      clearTimeout(timers.get(scroller))
      scroller.setAttribute('data-scrolling', '')
      timers.set(scroller, setTimeout(() => scroller.removeAttribute('data-scrolling'), LINGER_MS))
    },
    { capture: true, passive: true },
  )
}
