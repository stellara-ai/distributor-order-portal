/**
 * Agreeing to text messages from a business, and withdrawing. Called from the public opt-in page
 * (anyone, by phone number, for the business whose address the page is on), from a signed-in
 * person's notification settings, or by an AI agent ("text me about my orders", "stop the offers").
 *
 * The words kept with each answer are built here from the business's own name, never taken from
 * the page, so the record shows exactly what was offered.
 */

import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { type ConsentLanguage, consentWording, type SmsConsentKind, smsConsentKinds } from '../core/smsConsent.ts'
import { usPhone } from '../core/phone.ts'
import { parsed } from './chefOrders.ts'

export interface ConsentAnswer {
  phone: string
  kind: SmsConsentKind
  granted: boolean
  wording: string
  language: ConsentLanguage
}

export interface PublicConsentStore {
  /** The business whose address the page is opened at; none at an address that is no business's. */
  businessAt(host: string): Promise<{ id: string; name: string } | undefined>
  /** Keeps the answers from the opt-in page. Refuses `too_many` past 10 answers a day for one phone. */
  record(businessId: string, answers: ConsentAnswer[]): Promise<void>
}

export interface MyConsentStore {
  /** The caller's own membership, with their business's name and the phone on their account. */
  me(): Promise<{ membershipId: string; businessId: string; businessName: string; phone: string | undefined } | undefined>
  /** The phone the caller last answered for, and the latest answer of each kind for it. */
  latest(membershipId: string): Promise<{ phone: string; kind: SmsConsentKind; granted: boolean }[]>
  /** Keeps one answer for the caller's own membership. */
  record(me: { membershipId: string; businessId: string }, answer: ConsentAnswer): Promise<void>
  /** Puts the phone on the caller's own membership: where their texts, sign-in codes included, go. */
  setPhone(membershipId: string, phone: string): Promise<void>
}

const HOST = /^[a-z0-9.-]{3,253}(:\d{2,5})?$/
const language = z.enum(['en', 'es'])
const phone = z.string().trim().max(40).transform((typed, context) => usPhone(typed) ?? (context.addIssue({ code: 'custom', message: 'phone' }), z.NEVER))

const optInInput = z
  .object({ host: z.string().toLowerCase().regex(HOST), phone, orders: z.boolean(), marketing: z.boolean(), language })
  .refine((said) => said.orders || said.marketing)

/**
 * From the public opt-in page: the boxes the person ticked, each kept as a yes with its words. A box
 * left empty is not a no (nothing was asked of them), so it is not kept. Safe to send again: one
 * more yes for the same phone changes nothing that holds.
 */
export async function optIn(store: PublicConsentStore, raw: unknown): Promise<{ recorded: SmsConsentKind[] }> {
  const said = parsed(optInInput, raw)
  const business = await store.businessAt(said.host.replace(/:\d+$/, ''))
  if (!business) throw new RefusedError('not_allowed')
  const kinds = smsConsentKinds.filter((kind) => said[kind])
  await store.record(business.id, kinds.map((kind) => ({ phone: said.phone, kind, granted: true, wording: consentWording(kind, said.language, business.name), language: said.language })))
  return { recorded: kinds }
}

export interface MySmsConsent {
  /** The number the answers are for: the one last answered for, else the one on the account. */
  phone: string | undefined
  orders: boolean
  marketing: boolean
  business: string
  /** Whether they have ever answered: until then, the app asks once. */
  answered: boolean
}

/** How the caller's own answers stand, for their notification settings. */
export async function mySmsConsent(store: MyConsentStore): Promise<MySmsConsent> {
  const me = await store.me()
  if (!me) throw new RefusedError('not_allowed')
  const rows = await store.latest(me.membershipId)
  const phoneNow = rows[0]?.phone ?? (me.phone ? usPhone(me.phone) : undefined)
  const holds = (kind: SmsConsentKind) => rows.find((row) => row.phone === phoneNow && row.kind === kind)?.granted ?? false
  return { phone: phoneNow, orders: holds('orders'), marketing: holds('marketing'), business: me.businessName, answered: rows.length > 0 }
}

const setInput = z.object({ phone, kind: z.enum(smsConsentKinds), granted: z.boolean(), language })

/**
 * Agrees or withdraws for one kind, for the caller's own number, which becomes the phone on their
 * account. Gives how they stand after.
 */
export async function setMySmsConsent(store: MyConsentStore, raw: unknown): Promise<MySmsConsent> {
  const said = parsed(setInput, raw)
  const me = await store.me()
  if (!me) throw new RefusedError('not_allowed')
  const now = await mySmsConsent(store)
  // The number they give is theirs: their sign-in codes go there too (owner, 2026-12-09).
  if ((me.phone ? usPhone(me.phone) : undefined) !== said.phone) await store.setPhone(me.membershipId, said.phone)
  const holds = now.phone === said.phone && now[said.kind]
  if (holds !== said.granted) {
    await store.record(me, { phone: said.phone, kind: said.kind, granted: said.granted, wording: consentWording(said.kind, said.language, me.businessName), language: said.language })
  }
  return mySmsConsent(store)
}
