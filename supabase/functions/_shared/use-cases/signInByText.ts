/**
 * Signing in by text (owner, 2026-12-09). On the sign-in page the person chooses "Text me a code"
 * or "Email me a code". Supabase Auth still makes, limits and checks every code; this keeps the
 * choice for a few minutes, and the Send Email hook then texts the next code for that address from
 * the number of the business whose page it was, to the phone on the person's account there.
 *
 * A code always arrives: with no phone, no texting number, or a text that cannot go (a number that
 * sent STOP, Votel down), it is emailed instead. The person asked for this one text, so it needs no
 * text opt-in (it goes under the 2FA use case of the business's registered campaign).
 *
 * Nothing here logs the code, the address or the phone.
 */
import * as z from 'zod'

import type { Language } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import { signInLink } from '../core/signInLink.ts'
import { smsCodeText } from '../core/sms.ts'
import { parsed } from './chefOrders.ts'

/** How long a choice of text holds: long enough for the code to be asked for right after. */
export const SIGN_IN_CHOICE_MS = 10 * 60_000

export interface SignInChoiceStore {
  /** The business whose address the page is opened at; none at an address that is no business's. */
  businessAt(host: string): Promise<{ id: string; name: string } | undefined>
  keep(businessId: string, email: string, until: Date): Promise<void>
  drop(businessId: string, email: string): Promise<void>
}

const HOST = /^[a-z0-9.-]{3,253}(:\d{2,5})?$/
const choiceInput = z.object({
  host: z.string().toLowerCase().regex(HOST),
  email: z.string().trim().toLowerCase().pipe(z.email().max(320)),
  by: z.enum(['text', 'email']),
})

/**
 * Keeps, or forgets, that the next code for this address goes by text. Answers the same for any
 * address, so it tells nobody who has an account.
 */
export async function chooseSignInWay(store: SignInChoiceStore, raw: unknown, now: () => Date = () => new Date()): Promise<Record<string, never>> {
  const { host, email, by } = parsed(choiceInput, raw)
  const business = await store.businessAt(host.replace(/:\d+$/, ''))
  if (!business) throw new RefusedError('not_allowed')
  if (by === 'text') await store.keep(business.id, email, new Date(now().getTime() + SIGN_IN_CHOICE_MS))
  else await store.drop(business.id, email)
  return {}
}

export interface CodeDelivery {
  /** Takes (and forgets) the choice of text for this address: the business it was made at, while it holds. */
  takeChoice(email: string): Promise<string | undefined>
  /** The person at that business: the phone on their account there, their language, the business's name and address. */
  person(businessId: string, userId: string): Promise<{ phone?: string; language: Language; business: string; host?: string } | undefined>
  /** Texts from the business's own number; false when it has none. Throws when the text cannot go. */
  sendText(businessId: string, phone: string, text: string): Promise<boolean>
  sendEmail(): Promise<void>
}

/**
 * Texts the code, with the link that signs in with a tap, when the person chose text and it can go;
 * else emails it. Says which.
 */
export async function deliverSignInCode(deps: CodeDelivery, { userId, email, code, tokenHash }: { userId: string; email: string; code: string; tokenHash?: string }): Promise<'text' | 'email'> {
  try {
    const businessId = await deps.takeChoice(email.trim().toLowerCase())
    const person = businessId ? await deps.person(businessId, userId) : undefined
    if (businessId && person?.phone) {
      const link = person.host && tokenHash ? signInLink(person.host, tokenHash) : undefined
      const text = smsCodeText({ business: person.business, code, ...(person.host ? { host: person.host } : {}), ...(link ? { link } : {}), language: person.language })
      if (await deps.sendText(businessId, person.phone, text)) return 'text'
    }
  } catch (error) {
    // Only the cause's own words: never the code, the address or the phone.
    console.warn(`sign-in code by text not sent, emailing it: ${error instanceof Error ? error.message : 'unknown'}`)
  }
  await deps.sendEmail()
  return 'email'
}
