import { watch } from 'vue'
import type { Router } from 'vue-router'

import { mayOpen, type Permission } from '@core/permissions'

import { type SessionSource, useSessionStore } from '@/features/session'

/**
 * Keeps the store in step with the person signed in, everyone else out of every screen that is
 * not public, and each person to the screens their permissions open: a driver never opens the office's.
 * The server checks every read and change again; this only keeps people where they belong.
 */
export function guard(router: Router, source: SessionSource, forget: () => void): void {
  const session = useSessionStore()
  /** The signed-in person's permissions, in every business, read once per person. */
  let roles: Promise<Permission[] | undefined> | undefined
  const rolesOf = () =>
    (roles ??= source.listMemberships().then(
      (memberships) => memberships.flatMap((membership) => membership.permissions),
      (error: unknown) => {
        // Unread, the screen opens and the server refuses what is not theirs; reading is tried again next time.
        console.error('Reading the roles failed', error)
        roles = undefined
        return undefined
      },
    ))
  // What one person read is never shown to the next.
  watch(
    () => session.user?.id,
    (_id, before) => {
      roles = undefined
      if (before !== undefined) forget()
    },
    { flush: 'sync' },
  )
  const known = source.currentUser().then(session.set, (error: unknown) => {
    console.error('Reading the session failed', error)
    session.set(undefined)
  })
  source.onChange((user) => {
    const wasSignedIn = session.user !== undefined
    session.set(user)
    // Signed out in another tab, or by the server. Only someone who was signed in: the first answer
    // can come before the first screen opens, and must not send a public page to sign-in.
    const { meta, fullPath } = router.currentRoute.value
    if (wasSignedIn && session.ready && !user && !meta.public) void router.replace({ name: 'sign-in', query: { redirect: fullPath } })
  })
  router.beforeEach(async (to) => {
    await known
    if (!session.user && !to.meta.public) return { name: 'sign-in', query: to.fullPath === '/' ? {} : { redirect: to.fullPath }, replace: true }
    if (session.user && to.name === 'sign-in') return { name: 'home', replace: true }
    // Each level asks its own: Negocio's settings inside the office open for whoever keeps them.
    const wanted = to.matched.map((record) => record.meta.opens).filter((parts) => parts !== undefined)
    if (session.user && wanted.length > 0) {
      const mine = await rolesOf()
      if (mine && !wanted.every((parts) => parts.some((part) => mayOpen(mine, part)))) return { name: 'home', replace: true }
      const needs = to.matched.map((record) => record.meta.needs).filter((permission) => permission !== undefined)
      if (mine && !needs.every((permission) => mine.includes(permission))) return { name: 'home', replace: true }
    }
    return true
  })
}
