/**
 * A link that signs someone in with one tap, sent with every sign-in code (owner, 2026-12-09). It
 * opens a page of the app that asks for the tap before using it: email scanners and the previews
 * phones make of texted links open links by themselves, and must not spend it.
 *
 * The token stays after `#`, which a browser never sends to a server, so no access log keeps it.
 * Pure, no I/O: shared by the Send Email hook, which makes the link, and the page, which reads it.
 */
import { appLink } from './appLink.ts'

/** The page a sign-in link opens. Short, as it goes in a text. */
export const SIGN_IN_LINK_PATH = '/in'

const TOKEN_HASH = /^[A-Za-z0-9_-]{16,128}$/

/** The link for this token at the business's address; none for a token that is not one. */
export function signInLink(host: string, tokenHash: string): string | undefined {
  return TOKEN_HASH.test(tokenHash) ? `${appLink(host, SIGN_IN_LINK_PATH)}#${tokenHash}` : undefined
}

/** The token in a sign-in link's address after `#`; none when it is not one. */
export function tokenHashOf(fragment: string): string | undefined {
  const token = fragment.replace(/^#/, '')
  return TOKEN_HASH.test(token) ? token : undefined
}
