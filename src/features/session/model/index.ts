export interface SignedInUser {
  id: string
  email: string
}

import type { Permission, ReadyRole } from '@core/permissions'

/** The signed-in person's place in one business: their role, and all it and their roles at locations allow. */
export interface Membership {
  id: string
  name: string
  role: { ready?: ReadyRole; name?: string }
  permissions: Permission[]
  business: { id: string; name: string }
}

/** Why signing in did not go through, each with its own words on the screen. */
export const signInProblems = ['wrongCode', 'tooMany', 'notSent', 'offline'] as const
export type SignInProblem = (typeof signInProblems)[number]

/** How a sign-in code comes: by text to the phone on the account, or by email. */
export type CodeWay = 'text' | 'email'

export class SignInError extends Error {
  constructor(readonly problem: SignInProblem) {
    super(`Signing in failed: ${problem}`)
    this.name = 'SignInError'
  }
}

/** Where to go after signing in: only a page of this app, never an address from outside. */
export function safeRedirect(wanted: unknown): string {
  return typeof wanted === 'string' && /^\/(?![/\\])/.test(wanted) ? wanted : '/'
}
