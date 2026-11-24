import { ref } from 'vue'

import { UNDO_MS } from '@core/orderStatus'

/**
 * What the notice after Confirm, or after a new delivery day, says: whether it worked, and for which orders. One
 * order reads "Main kitchen · Tomorrow"; several, from "Confirm all ready", "4 orders".
 */
export interface ConfirmedNotice {
  /** `changed`: refused, because the kitchen changed the order since the office saw it. `moved`: its delivery day was changed. */
  kind: 'confirmed' | 'failed' | 'changed' | 'moved' | 'undone' | 'undoFailed' | 'undoExpired'
  references: string[]
  /** What the second line says, already in the person's language. */
  label: string
  /** Changes with every confirmation, so a second one restarts the notice's time. */
  id: number
}

/** A confirmation (one order or a batch) that can be taken back. */
export type Undoable = Pick<ConfirmedNotice, 'references' | 'label'>

// One notice for all the office's screens: it stays when Confirm moves to the next
// order or back to the list. Only the latest confirmation (one order or a batch) can be
// undone from it or by the keyboard, for as long as the rule allows; an earlier one, from its own order.
const current = ref<ConfirmedNotice>()
let latest: (Undoable & { at: number }) | undefined
let count = 0

export function useConfirmNotice() {
  return {
    current,
    show(notice: Omit<ConfirmedNotice, 'id'>) {
      count += 1
      current.value = { ...notice, id: count }
      if (notice.kind === 'confirmed') latest = { references: notice.references, label: notice.label, at: Date.now() }
      // Taken back, even in part, it is no longer the latest.
      if (notice.kind === 'undone' && latest?.references.some((reference) => notice.references.includes(reference))) latest = undefined
    },
    dismiss() {
      current.value = undefined
    },
    /** The latest confirmation, while it can still be undone, whether or not its notice is still there. */
    undoable(): Undoable | undefined {
      return latest && Date.now() - latest.at < UNDO_MS ? latest : undefined
    },
  }
}
