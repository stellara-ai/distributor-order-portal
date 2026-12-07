import { watch } from 'vue'
import type { RouteLocationNamedRaw, Router } from 'vue-router'

import { type AppPart, mayOpen, type Permission } from '@core/permissions'

import { type SessionSource, useSessionStore } from '@/features/session'
import { customerView } from '@/shared/customerView'

import { missingFor, refused } from './noAccess'

/**
 * Keeps the store in step with the person signed in, everyone else out of every screen that is
 * not public, and each person to the screens their permissions open: a driver never opens the office's.
 * The server checks every read and change again; this only keeps people where they belong.
 */
/**
 * An order's link for the other side, opened by someone who cannot open that side: the same order
 * where they can. The office opening a customer's link (or someone testing with their own inbox)
 * lands on the office's page for it; a customer opening the office's, on their own history of it.
 */
export function sameOrderElsewhere(to: { name?: unknown; params: Record<string, unknown>; query: Record<string, unknown> }, mine: readonly Permission[]): RouteLocationNamedRaw | undefined {
  const reference = to.name === 'order-history' ? to.query.order : to.name === 'office-order' ? to.params.reference : undefined
  if (typeof reference !== 'string' || reference === '') return undefined
  if (to.name === 'order-history' && mayOpen(mine, 'orders')) return { name: 'office-order', params: { reference } }
  if (to.name === 'office-order' && mayOpen(mine, 'ordering')) return { name: 'order-history', query: { order: reference } }
  return undefined
}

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
    const levels = to.matched.map((record) => ({ opens: record.meta.opens, needs: record.meta.needs }))
    if (session.user && levels.some((level) => level.opens !== undefined)) {
      const mine = await rolesOf()
      // The office opens ordering only to see a location as its people do (`customerView`), view only.
      const opens = (part: AppPart) => mayOpen(mine ?? [], part) || (part === 'ordering' && customerView() !== undefined && mayOpen(mine ?? [], 'orders'))
      const missing = mine && missingFor(levels, mine, opens)
      if (mine && missing) {
        // An order's link for the other side opens the same order on theirs; anything else says what their role lacks, at the address asked for.
        const elsewhere = sameOrderElsewhere(to, mine)
        if (elsewhere) return { ...elsewhere, replace: true }
        refused.value = missing
        return { name: 'no-access', params: { refused: to.path.substring(1).split('/') }, query: to.query, hash: to.hash, replace: true }
      }
    }
    return true
  })
}
