import { defineStore } from 'pinia'
import { ref } from 'vue'

import type { SignedInUser } from '../model'

/** Who is signed in on this device. `ready` once it is known, either way. */
export const useSessionStore = defineStore('session', () => {
  const user = ref<SignedInUser>()
  const ready = ref(false)

  function set(next: SignedInUser | undefined) {
    // The same person again, as when a tab is opened or a token renewed, changes nothing.
    if (next?.id !== user.value?.id) user.value = next
    ready.value = true
  }

  return { user, ready, set }
})
