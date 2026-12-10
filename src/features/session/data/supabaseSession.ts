import * as z from 'zod'

import { api } from '@/shared/api/client'
import { chooseSignInWay } from '@/shared/api/signInChoice'
import { isPermission, type Permission, readyRoles } from '@core/permissions'

import { SignInError, type SignedInUser } from '../model'
import type { SessionSource } from './source'

interface AuthProblem {
  code?: string
  status?: number
}

/** The address has no account. Said to nobody: the screen answers as if a code was sent. */
function isUnknownAddress({ code }: AuthProblem): boolean {
  return code === 'otp_disabled' || code === 'signup_disabled' || code === 'user_not_found'
}

function signInError({ code, status }: AuthProblem, wrong: 'wrongCode' | 'notSent'): SignInError {
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return new SignInError('tooMany')
  // No status means the request never got an answer.
  if (status === undefined || status === 0) return new SignInError('offline')
  return new SignInError(status >= 500 ? 'notSent' : wrong)
}

function userOf(user: { id: string; email?: string } | null | undefined): SignedInUser | undefined {
  return user ? { id: user.id, email: user.email ?? '' } : undefined
}

const roleRow = z.object({
  ready: z.enum(Object.keys(readyRoles) as [keyof typeof readyRoles, ...(keyof typeof readyRoles)[]]).nullable(),
  name: z.string().nullable(),
  permissions: z.array(z.string()),
})
const membershipRows = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    roles: roleRow,
    membership_locations: z.array(z.object({ roles: roleRow.pick({ permissions: true }).nullable() })),
    businesses: z.object({ id: z.string(), name: z.string() }),
  }),
)

export function createSupabaseSession(): SessionSource {
  return {
    async currentUser() {
      const { data } = await api().auth.getSession()
      return userOf(data.session?.user)
    },
    onChange(changed) {
      const { data } = api().auth.onAuthStateChange((_event, session) => changed(userOf(session?.user)))
      return () => data.subscription.unsubscribe()
    },
    async requestCode(email, by) {
      try {
        await chooseSignInWay(globalThis.location.host, email, by)
      } catch (error) {
        // Without the choice kept, the code would come by email: only a text must stop here.
        console.error('Keeping how the code comes failed', error)
        if (by === 'text') throw new SignInError(globalThis.navigator?.onLine === false ? 'offline' : 'notSent')
      }
      const { error } = await api().auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
      if (error && !isUnknownAddress(error)) throw signInError(error, 'notSent')
    },
    async verifyCode(email, code) {
      const { data, error } = await api().auth.verifyOtp({ email, token: code, type: 'email' })
      if (error) throw signInError(error, 'wrongCode')
      const user = userOf(data.user)
      if (!user) throw new SignInError('wrongCode')
      return user
    },
    async signInWithLink(tokenHash) {
      // Supabase's own page would sign in on opening; this one asks for a tap first (`@core/signInLink`).
      const { data, error } = await api().auth.verifyOtp({ token_hash: tokenHash, type: 'email' })
      if (error) throw signInError(error, 'wrongCode')
      const user = userOf(data.user)
      if (!user) throw new SignInError('wrongCode')
      return user
    },
    async signOut() {
      // This device only. Its copy of the session goes even when the server cannot be told.
      const { error } = await api().auth.signOut({ scope: 'local' })
      if (error) console.error('Signing out on the server failed', error)
    },
    async listMemberships() {
      const { data: session } = await api().auth.getSession()
      const userId = session.session?.user.id
      if (!userId) return []
      // The office reads everyone's, so a person asks for their own.
      const { data, error } = await api()
        .from('memberships')
                // Each link to roles named: memberships reach roles directly and through their locations.
        .select('id, name, roles!memberships_role_id_business_id_fkey (ready, name, permissions), membership_locations (roles!membership_locations_role_id_business_id_fkey (permissions)), businesses (id, name)')
        .eq('user_id', userId)
        .is('removed_at', null)
      if (error) throw new Error(`Reading memberships failed: ${error.code}`)
      return membershipRows.parse(data).map(({ id, name, roles, membership_locations, businesses }) => ({
        id,
        name,
        role: { ...(roles.ready ? { ready: roles.ready } : {}), ...(roles.name ? { name: roles.name } : {}) },
        // A role held at one of their locations counts there, so it may open ordering too.
        permissions: [...new Set([...roles.permissions, ...membership_locations.flatMap((place) => place.roles?.permissions ?? [])])].filter(isPermission) as Permission[],
        business: businesses,
      }))
    },
  }
}
