export interface SignedInUser {
  id: string
  email: string
}

export const roles = ['admin', 'driver', 'client'] as const
export type Role = (typeof roles)[number]

/** The signed-in person's place in one business. */
export interface Membership {
  id: string
  name: string
  role: Role
  business: { id: string; name: string }
}

/** Why signing in did not go through, each with its own words on the screen. */
export const signInProblems = ['wrongCode', 'tooMany', 'notSent', 'offline'] as const
export type SignInProblem = (typeof signInProblems)[number]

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
