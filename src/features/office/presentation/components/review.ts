/** The open order's first line without a price. */
export function firstLineToLook(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-line][data-needs-look]')
}

/**
 * Where the open order wants the office first: the answer to a cancel request, then the
 * new day of a late order, then the first line without a price.
 */
export function firstToLook(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-answer]') ?? document.querySelector<HTMLElement>('[data-look]') ?? firstLineToLook()
}

/** Takes the office there, in the middle of the screen, clear of the bars. Review in a desk row and Enter do this. */
export function goToLook(): void {
  const target = firstToLook()
  target?.scrollIntoView({ block: 'center' })
  target?.focus({ preventScroll: true })
}
