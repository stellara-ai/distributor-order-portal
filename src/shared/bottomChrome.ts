import { onBeforeUnmount, onMounted, type Ref } from 'vue'

/**
 * Tells the page how tall the bar fixed at the bottom of the screen is (`--bottom-chrome`), while it
 * is on screen, so notices float just above it. For the one bottom bar on a screen: the action bar,
 * or the driver's tabs.
 */
export function useBottomChrome(element: Ref<HTMLElement | null | undefined>): void {
  let observer: ResizeObserver | undefined
  onMounted(() => {
    const root = document.documentElement
    observer = new ResizeObserver(([entry]) => root.style.setProperty('--bottom-chrome', `${entry?.borderBoxSize[0]?.blockSize ?? 0}px`))
    if (element.value) observer.observe(element.value)
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    document.documentElement.style.removeProperty('--bottom-chrome')
  })
}
