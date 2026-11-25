import { inject, type InjectionKey } from 'vue'

import type { Membership, SignedInUser } from '../model'

/** Signing in by emailed code, by invitation only, and what the person may open. */
export interface SessionSource {
  /** The person signed in on this device, from an earlier visit too. */
  currentUser(): Promise<SignedInUser | undefined>
  /** Called whenever the person changes: signed in, signed out, here or in another tab. Returns how to stop. */
  onChange(changed: (user: SignedInUser | undefined) => void): () => void
  /** Emails a code to an invited person. The same for any address, so it tells nobody who is invited. */
  requestCode(email: string): Promise<void>
  verifyCode(email: string, code: string): Promise<SignedInUser>
  signOut(): Promise<void>
  listMemberships(): Promise<Membership[]>
}

export const sessionSourceKey: InjectionKey<SessionSource> = Symbol('session-source')

export function useSessionSource(): SessionSource {
  const source = inject(sessionSourceKey)
  if (!source) throw new Error('No session source was provided above this screen.')
  return source
}
