import { inject, type InjectionKey } from 'vue'

import type { CodeWay, Membership, SignedInUser } from '../model'

/** Signing in by emailed code, by invitation only, and what the person may open. */
export interface SessionSource {
  /** The person signed in on this device, from an earlier visit too. */
  currentUser(): Promise<SignedInUser | undefined>
  /** Called whenever the person changes: signed in, signed out, here or in another tab. Returns how to stop. */
  onChange(changed: (user: SignedInUser | undefined) => void): () => void
  /**
   * Sends a code to an invited person, by text to the phone on their account or by email. A text
   * that cannot go (no phone on the account) comes by email. The same for any address, so it tells
   * nobody who is invited.
   */
  requestCode(email: string, by: CodeWay): Promise<void>
  verifyCode(email: string, code: string): Promise<SignedInUser>
  /** Signs in with the token of a link sent with a code (`@core/signInLink`). It works once. */
  signInWithLink(tokenHash: string): Promise<SignedInUser>
  signOut(): Promise<void>
  listMemberships(): Promise<Membership[]>
}

export const sessionSourceKey: InjectionKey<SessionSource> = Symbol('session-source')

export function useSessionSource(): SessionSource {
  const source = inject(sessionSourceKey)
  if (!source) throw new Error('No session source was provided above this screen.')
  return source
}
