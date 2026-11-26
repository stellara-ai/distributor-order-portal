import { defineStore } from 'pinia'
import { ref } from 'vue'

import { UNDO_MS } from '@core/orderStatus'

import type { ConfirmedNotice, Undoable } from '../model/notice'

/**
 * One notice for all the office's screens: it stays when Confirm moves to the next
 * order or back to the list. Only the latest confirmation (one order or a batch) can be
 * undone from it or by the keyboard, for as long as the rule allows; an earlier one, from its own order.
 */
export const useNoticeStore = defineStore('office-notice', () => {
  const current = ref<ConfirmedNotice>()
  let latest: (Undoable & { until: number }) | undefined
  let count = 0

  function show(notice: Omit<ConfirmedNotice, 'id'>) {
    count += 1
    current.value = { ...notice, id: count }
    if (notice.kind === 'confirmed') {
      latest = { references: notice.references, label: notice.label, until: notice.until ? Date.parse(notice.until) : Date.now() + UNDO_MS }
    }
    // Taken back, even in part, it is no longer the latest.
    if (notice.kind === 'undone' && latest?.references.some((reference) => notice.references.includes(reference))) latest = undefined
  }

  function dismiss() {
    current.value = undefined
  }

  /** The latest confirmation, while it can still be undone, whether or not its notice is still there. */
  function undoable(): Undoable | undefined {
    return latest && Date.now() < latest.until ? latest : undefined
  }

  return { current, show, dismiss, undoable }
})
