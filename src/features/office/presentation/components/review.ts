import { readonly, ref } from 'vue'

import type { OfficeOrder } from '../../model'
import { needsALook } from './inbox'

/**
 * Review before Confirm, on every office screen. Until the office has been taken to
 * an order's line without a price (product or request), that order offers Review,
 * not Confirm: in a desk row, as the open order's main button, on Enter, and on the
 * phone. Afterwards it can be confirmed as it is. One record for all screens, kept
 * for this visit only; once the line is priced the order no longer needs a look.
 */
const reviewed = ref(new Set<string>())

/** The open order's first line without a price: what "needs a look" means. */
export function firstLineToLook(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-line][data-needs-look]')
}

export function useReview() {
  function needsReview(order: OfficeOrder): boolean {
    return needsALook(order) && !reviewed.value.has(order.reference)
  }

  function markReviewed(reference: string) {
    if (!reviewed.value.has(reference)) reviewed.value = new Set(reviewed.value).add(reference)
  }

  /** Takes the office to the open order's first line without a price, in the middle of the screen, clear of the bars. */
  function goToLook(reference: string) {
    const line = firstLineToLook()
    if (!line) return
    line.scrollIntoView({ block: 'center' })
    line.focus({ preventScroll: true })
    markReviewed(reference)
  }

  return { reviewed: readonly(reviewed), needsReview, markReviewed, goToLook }
}
