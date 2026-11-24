import { ref } from 'vue'

/**
 * What the notice after Confirm, or after a new delivery day, says: whether it worked, and for which orders. One
 * order reads "Main kitchen · Tomorrow"; several, from "Confirm all ready", "4 orders".
 */
export interface ConfirmedNotice {
  /** `changed`: refused, because the kitchen changed the order since the office saw it. `moved`: its delivery day was changed. */
  kind: 'confirmed' | 'failed' | 'changed' | 'moved'
  references: string[]
  /** What the second line says, already in the person's language. */
  label: string
  /** Changes with every confirmation, so a second one restarts the notice's time. */
  id: number
}

// One notice for all the office's screens: it stays when Confirm moves to the next
// order or back to the list. Only the latest confirmation (one order or a batch) can be undone.
const current = ref<ConfirmedNotice>()
let count = 0

export function useConfirmNotice() {
  return {
    current,
    show(notice: Omit<ConfirmedNotice, 'id'>) {
      count += 1
      current.value = { ...notice, id: count }
    },
    dismiss() {
      current.value = undefined
    },
  }
}
