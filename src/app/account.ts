import { computed, watch } from 'vue'
import type { Router } from 'vue-router'

import { useDraftStore } from '@/features/ordering'
import { type SessionSource, useSessionStore } from '@/features/session'
import type { Account } from '@/shared/account'
import { showOnAppIcon } from '@/shared/appBadge'

/**
 * Who is signed in, and signing out: kitchens and drivers share devices, so the orders not sent,
 * this device's app alerts and the count on the app's icon go with the person, and come back for
 * the next person who signs in where the device allows them.
 */
export function createAccount(router: Router, source: SessionSource, forgetDevice: () => Promise<void> = async () => undefined, resumeDevice: () => Promise<void> = async () => undefined): Account {
  const session = useSessionStore()
  const drafts = useDraftStore()
  // Whoever signs in gets this device's alerts back, where the device already allows them.
  watch(
    () => session.user?.id,
    (id, before) => {
      if (id && id !== before) void resumeDevice()
    },
  )
  return {
    email: computed(() => session.user?.email),
    unsent: computed(() => drafts.unsent),
    async signOut() {
      // While still signed in: the server forgets this device only for its own person.
      await forgetDevice().catch(() => undefined)
      await source.signOut()
      showOnAppIcon(0)
      drafts.eraseUnsent()
      session.set(undefined)
      // Not back to this screen: the next person may not be allowed on it.
      await router.replace({ name: 'sign-in' })
    },
  }
}
