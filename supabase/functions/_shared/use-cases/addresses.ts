/**
 * Checking a typed address against Google, and finding one by a place's name (decided 2026-11-30).
 * On saving, the office sees Google's form of what it typed and picks one; or it finds a place by
 * name and picks a suggestion.
 * Google is asked through the server only, so its key never reaches a browser. A day's lookups are
 * capped across all businesses, so a month stays inside Google's free amounts; past the cap, or
 * when Google does not answer, the office types the address by hand, as it always could.
 * An AI agent finds an address the same way ("what's the address of Coral Gables Hospital").
 */
import * as z from 'zod'

import { type AddressCheck, addressFromGoogle, addressFromValidation, type AddressSuggestion, type CheckedAddress, type GooglePlace, type LookupAnswer, type ValidationResult } from '../core/address.ts'
import { parsed } from './chefOrders.ts'

/** Google's Places API (New), behind the app's own interface. */
export interface AddressLookup {
  suggest(text: string, session: string, language: 'en' | 'es'): Promise<AddressSuggestion[]>
  /** Ends the search's session: Google bills it once. */
  place(placeId: string, session: string, language: 'en' | 'es'): Promise<GooglePlace>
  /** Address Validation: Google's standard form of a typed US address. */
  validate(lines: string[]): Promise<ValidationResult>
}

/** Today's lookups so far; refuses someone who may not change clients or the business's details. */
export interface LookupAllowance {
  /** False once today's cap for that kind is reached. */
  take(kind: LookupKind): Promise<boolean>
}

export type LookupKind = 'suggest' | 'pick' | 'check'

const language = z.enum(['en', 'es'])
// Google's session token: a version 4 UUID, fresh for every search.
const session = z.uuid()
const suggestInput = z.object({ text: z.string().trim().min(3).max(200), session, language })
const pickInput = z.object({ placeId: z.string().min(1).max(300), session, language })
const checkInput = z.object({ lines: z.array(z.string().trim().max(120)).max(4).transform((given) => given.filter(Boolean)).pipe(z.array(z.string()).min(1)) })

async function ask<T>(allowance: LookupAllowance, kind: LookupKind, call: () => Promise<T>): Promise<LookupAnswer<T>> {
  if (!(await allowance.take(kind))) return { status: 'limit' }
  try {
    return { status: 'ok', result: await call() }
  } catch (failure) {
    // Typing the address by hand still works, so the office is never stuck on Google.
    console.warn(`addresses: Google did not answer a ${kind}`, failure instanceof Error ? failure.message : failure)
    return { status: 'unavailable' }
  }
}

export async function suggestAddresses(lookup: AddressLookup, allowance: LookupAllowance, raw: unknown): Promise<LookupAnswer<AddressSuggestion[]>> {
  const input = parsed(suggestInput, raw)
  return ask(allowance, 'suggest', () => lookup.suggest(input.text, input.session, input.language))
}

/** The checked parts of the picked place; none when it is not a street address (a city, a road with no number). */
export async function pickAddress(lookup: AddressLookup, allowance: LookupAllowance, raw: unknown): Promise<LookupAnswer<CheckedAddress | null>> {
  const input = parsed(pickInput, raw)
  const found = await ask(allowance, 'pick', () => lookup.place(input.placeId, input.session, input.language))
  return found.status === 'ok' ? { status: 'ok', result: addressFromGoogle(found.result) ?? null } : found
}

/** Google's standard form of a typed address, and whether to take it without asking. */
export async function checkAddress(lookup: AddressLookup, allowance: LookupAllowance, raw: unknown): Promise<LookupAnswer<AddressCheck>> {
  const input = parsed(checkInput, raw)
  const found = await ask(allowance, 'check', () => lookup.validate(input.lines))
  return found.status === 'ok' ? { status: 'ok', result: addressFromValidation(found.result) } : found
}
