import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * What this device knows about the last send whose answer was lost. One for every
 * ordering screen: a check started on one is seen on the next.
 */
export const useSendsStore = defineStore('order-sends', () => {
  /** The office is being asked whether it has the order. */
  const checking = ref(false)
  /** The question itself failed. */
  const checkFailed = ref(false)
  /** The order, by its draft key, whose last send is known not to have arrived, until it sends again or closes the notice. */
  const notSentAt = ref<string>()

  return { checking, checkFailed, notSentAt }
})
