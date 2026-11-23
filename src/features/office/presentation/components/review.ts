/**
 * The open order's first line without a price, which is what "needs a look" means
 * apart from being late. Review in a desk row, Enter and the order's notice go to it.
 */
export function firstLineToLook(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-line][data-needs-look]')
}

/** Takes the office to that line, in the middle of the screen, clear of the bars. */
export function goToLook(): void {
  const line = firstLineToLook()
  line?.scrollIntoView({ block: 'center' })
  line?.focus({ preventScroll: true })
}
