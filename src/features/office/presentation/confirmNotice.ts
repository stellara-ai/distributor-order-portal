import { ref } from 'vue'

/** What the notice after Confirm says: whether it worked, which order, where it goes and when. */
export interface ConfirmedNotice {
  kind: 'confirmed' | 'failed'
  reference: string
  location: string
  day: string
  /** Changes with every confirmation, so a second one restarts the notice's time. */
  id: number
}

// One notice for all the office's screens: it stays when Confirm moves to the next
// order or back to the list. Only the latest confirmation can be undone.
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
