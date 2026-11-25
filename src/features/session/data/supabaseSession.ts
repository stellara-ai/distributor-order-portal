import * as z from 'zod'

import { api } from '@/shared/api/client'
import { roles, SignInError, type SignedInUser } from '../model'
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

const membershipRows = z.array(
  z.object({ id: z.string(), name: z.string(), role: z.enum(roles), businesses: z.object({ id: z.string(), name: z.string() }) }),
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
    async requestCode(email) {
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
      const { data, error } = await api().from('memberships').select('id, name, role, businesses (id, name)').eq('user_id', userId).is('removed_at', null)
      if (error) throw new Error(`Reading memberships failed: ${error.code}`)
      return membershipRows.parse(data).map(({ businesses, ...membership }) => ({ ...membership, business: businesses }))
    },
  }
}
