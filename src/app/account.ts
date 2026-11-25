import { computed } from 'vue'
import type { Router } from 'vue-router'

import { useDraftStore } from '@/features/ordering'
import { type SessionSource, useSessionStore } from '@/features/session'
import type { Account } from '@/shared/account'

/** Who is signed in, and signing out: kitchens share devices, so the orders not sent go with the person. */
export function createAccount(router: Router, source: SessionSource): Account {
  const session = useSessionStore()
  const drafts = useDraftStore()
  return {
    email: computed(() => session.user?.email),
    unsent: computed(() => drafts.unsent),
    async signOut() {
      await source.signOut()
      drafts.eraseUnsent()
      session.set(undefined)
      // Not back to this screen: the next person may not be allowed on it.
      await router.replace({ name: 'sign-in' })
    },
  }
}
