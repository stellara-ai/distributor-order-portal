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

/** An order the kitchen changed since is to be looked at again. */
const asSeen = (order: OfficeOrder) => `${order.reference} ${order.chefChange?.at ?? ''}`

/** The open order's first line without a price: what "needs a look" means. */
export function firstLineToLook(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-line][data-needs-look]')
}

export function useReview() {
  function needsReview(order: OfficeOrder): boolean {
    return needsALook(order) && !reviewed.value.has(asSeen(order))
  }

  function markReviewed(order: OfficeOrder) {
    if (!reviewed.value.has(asSeen(order))) reviewed.value = new Set(reviewed.value).add(asSeen(order))
  }

  /** Takes the office to the open order's first line without a price, in the middle of the screen, clear of the bars. */
  function goToLook(order: OfficeOrder) {
    const line = firstLineToLook()
    if (!line) return
    line.scrollIntoView({ block: 'center' })
    line.focus({ preventScroll: true })
    markReviewed(order)
  }

  return { reviewed: readonly(reviewed), needsReview, markReviewed, goToLook }
}
