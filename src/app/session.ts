import { watch } from 'vue'
import type { Router } from 'vue-router'

import { type SessionSource, useSessionStore } from '@/features/session'

/** Keeps the store in step with the person signed in, and everyone else out of every screen that is not public. */
export function guard(router: Router, source: SessionSource, forget: () => void): void {
  const session = useSessionStore()
  // What one person read is never shown to the next.
  watch(() => session.user?.id, (_id, before) => before !== undefined && forget(), { flush: 'sync' })
  const known = source.currentUser().then(session.set, (error: unknown) => {
    console.error('Reading the session failed', error)
    session.set(undefined)
  })
  source.onChange((user) => {
    session.set(user)
    // Signed out in another tab, or by the server.
    const { meta, fullPath } = router.currentRoute.value
    if (session.ready && !user && !meta.public) void router.replace({ name: 'sign-in', query: { redirect: fullPath } })
  })
  router.beforeEach(async (to) => {
    await known
    if (!session.user && !to.meta.public) return { name: 'sign-in', query: to.fullPath === '/' ? {} : { redirect: to.fullPath }, replace: true }
    if (session.user && to.name === 'sign-in') return { name: 'home', replace: true }
    return true
  })
}
