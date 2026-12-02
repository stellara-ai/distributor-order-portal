/**
 * Google's Address Validation API for checking a typed address, Places API (New) for finding one by
 * name, and the day's lookup count in Supabase. Only Essentials fields are asked for when a place is
 * picked, so each search is billed at the lowest rate; no coordinates are asked for, since Google's
 * terms allow keeping them 30 days at most. The key is the business's own (Vault), else the
 * function's secret `GOOGLE_PLACES_KEY`.
 * Read 2026-11-30: developers.google.com/maps/documentation/places/web-service (Autocomplete (New),
 * Place Details (New), session pricing) and /address-validation (requests, response, policies).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { googlePlace, validationResult } from '../core/address.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { AddressLookup, LookupAllowance } from '../use-cases/addresses.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const places = 'https://places.googleapis.com/v1'
const validation = 'https://addressvalidation.googleapis.com/v1:validateAddress'
const suggestions = z.object({
  suggestions: z
    .array(z.object({ placePrediction: z.object({ placeId: z.string(), structuredFormat: z.object({ mainText: z.object({ text: z.string() }), secondaryText: z.object({ text: z.string() }).optional() }) }).optional() }))
    .default([]),
})

/** `keyFor` finds the key at each call: the caller's business's own, else the project's. */
export function createGoogleAddressLookup(keyFor: () => Promise<string | undefined>): AddressLookup {
  async function call(url: string, init: RequestInit, fields?: string): Promise<unknown> {
    const key = await keyFor()
    if (!key) throw new Error('GOOGLE_PLACES_KEY is not set')
    const headers = { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, ...(fields ? { 'X-Goog-FieldMask': fields } : {}) }
    const response = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(8_000) })
    if (!response.ok) throw new Error(`Google answered ${response.status}`)
    return response.json()
  }
  return {
    async suggest(text, session, language) {
      const body = { input: text, sessionToken: session, languageCode: language, includedRegionCodes: ['us'] }
      const answer = suggestions.parse(await call(`${places}/places:autocomplete`, { method: 'POST', body: JSON.stringify(body) }, 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat'))
      return answer.suggestions.flatMap(({ placePrediction: found }) =>
        found ? [{ id: found.placeId, main: found.structuredFormat.mainText.text, secondary: found.structuredFormat.secondaryText?.text ?? '' }] : [],
      )
    },
    async place(placeId, session, language) {
      const query = new URLSearchParams({ sessionToken: session, languageCode: language, regionCode: 'us' })
      // Essentials fields only: one Pro field would bill the whole pick at the higher rate.
      return googlePlace.parse(await call(`${places}/places/${encodeURIComponent(placeId)}?${query}`, { method: 'GET' }, 'id,addressComponents'))
    },
    async validate(lines) {
      const body = { address: { regionCode: 'US', addressLines: lines } }
      const answer = z.object({ result: validationResult }).parse(await call(validation, { method: 'POST', body: JSON.stringify(body) }))
      return answer.result
    },
  }
}

const placeRows = z.array(z.object({ business_id: z.string() }))

/** The day's count, kept by the database, which also checks the person may change addresses. */
interface Caller { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string }

/** The business whose office the caller works in; refused for anyone else. */
async function officeOf({ asPerson, userId }: Caller): Promise<string> {
  const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
  const [place] = rowsOf('the office', placeRows, result)
  if (!place) throw new RefusedError('not_allowed')
  return place.business_id
}

export function createLookupAllowance(caller: Caller): LookupAllowance {
  return {
    async take(kind) {
      const business = await officeOf(caller)
      return z.boolean().parse(savedBy('Counting an address lookup', await caller.asServer.rpc('take_address_lookup', { p_user: caller.userId, p_business: business, p_kind: kind })))
    },
  }
}

/** The caller's business's own Google key, read once per request; else `fallback`, the project's. */
export function businessPlacesKey(caller: Caller, fallback: string | undefined): () => Promise<string | undefined> {
  let found: Promise<string | undefined> | undefined
  return () =>
    (found ??= officeOf(caller).then(async (business) => {
      const { data, error } = await caller.asServer.rpc('business_secret', { p_business: business, p_kind: 'google_places_key' })
      if (error) throw new Error(`Reading the business's key failed: ${error.code}`)
      return typeof data === 'string' && data ? data : fallback
    }))
}
