/**
 * Addresses checked against Google (decided 2026-11-30, `stack/addresses.md` in stellara-skills).
 * The office types an address; on saving, Google's Address Validation suggests its standard form,
 * and the office picks the suggestion or keeps what it typed. Or it finds a place by name (Places
 * Autocomplete). The lines stay the address of record, as invoices and drivers read them; beside
 * them, the checked parts and Google's place id. An address kept as typed has no checked parts.
 *
 * Google's terms (read 2026-11-30): only the place id may be stored for good; coordinates for 30
 * days at most, so none are stored. An address the office confirms is its own and is kept.
 *
 * Pure, no I/O.
 */
import * as z from 'zod'

const part = (max: number) => z.string().trim().max(max)

export const checkedAddress = z.strictObject({
  placeId: z.string().min(1).max(300),
  street: part(120).min(1),
  /** Suite, unit or floor. */
  unit: part(60),
  city: part(80).min(1),
  state: part(40),
  zip: part(20),
  country: z.string().length(2),
})
export type CheckedAddress = z.infer<typeof checkedAddress>

/** What the name search lists while someone types: Google's place id and its two lines of text. */
export interface AddressSuggestion {
  id: string
  main: string
  secondary: string
}

/** A lookup's answer: past the day's cap (`limit`) or when Google does not answer (`unavailable`), the address is kept as typed. */
export type LookupAnswer<T> = { status: 'ok'; result: T } | { status: 'limit' } | { status: 'unavailable' }

/**
 * Google's answer to a typed address: its suggestion, or none when it could not place it, and
 * whether it is sure enough to take without asking (`accept`), wants the office to look (`confirm`),
 * or found nothing deliverable (`fix`).
 */
export interface AddressCheck {
  suggested: CheckedAddress | null
  next: 'accept' | 'confirm' | 'fix'
}

/** A place as Places API (New) returns it, with only Essentials fields asked for. */
export const googlePlace = z.object({
  id: z.string(),
  addressComponents: z.array(z.object({ longText: z.string().optional(), shortText: z.string().optional(), types: z.array(z.string()) })).default([]),
})
export type GooglePlace = z.infer<typeof googlePlace>

/** The parts of Address Validation's answer this app reads. */
export const validationResult = z.object({
  verdict: z.object({ possibleNextAction: z.string().optional(), validationGranularity: z.string().optional() }).default({}),
  address: z
    .object({
      postalAddress: z
        .object({ regionCode: z.string().optional(), postalCode: z.string().optional(), administrativeArea: z.string().optional(), locality: z.string().optional(), addressLines: z.array(z.string()).default([]) })
        .optional(),
    })
    .default({}),
  geocode: z.object({ placeId: z.string().optional() }).default({}),
})
export type ValidationResult = z.infer<typeof validationResult>

/**
 * The checked parts of a place Google returned, or none when it is not a street address someone
 * could deliver to (a city, a road with no number).
 */
export function addressFromGoogle(place: GooglePlace): CheckedAddress | undefined {
  const of = (type: string) => place.addressComponents.find((component) => component.types.includes(type))
  const long = (type: string) => of(type)?.longText?.trim() ?? ''
  const short = (type: string) => of(type)?.shortText?.trim() || long(type)
  const number = long('street_number')
  const road = short('route')
  const city = long('locality') || long('sublocality_level_1') || long('postal_town') || long('administrative_area_level_3')
  if (!number || !road || !city) return undefined
  return {
    placeId: place.id,
    street: `${number} ${road}`,
    unit: long('subpremise'),
    city,
    state: short('administrative_area_level_1'),
    zip: long('postal_code'),
    country: short('country').toUpperCase().slice(0, 2),
  }
}

// Down to the building (or a unit in it): anything coarser is not somewhere to deliver.
const deliverable = new Set(['PREMISE', 'SUB_PREMISE', 'PREMISE_PROXIMITY'])

/** Google's suggestion for a typed address, and how sure it is. */
export function addressFromValidation(result: ValidationResult): AddressCheck {
  const postal = result.address.postalAddress
  const [street = '', ...rest] = (postal?.addressLines ?? []).map((line) => line.trim()).filter(Boolean)
  const placeId = result.geocode.placeId
  const city = postal?.locality?.trim() ?? ''
  if (!postal || !placeId || !street || !city || !deliverable.has(result.verdict.validationGranularity ?? '')) return { suggested: null, next: 'fix' }
  const action = result.verdict.possibleNextAction
  return {
    suggested: {
      placeId,
      street,
      unit: rest.join(' '),
      city,
      state: postal.administrativeArea?.trim() ?? '',
      zip: postal.postalCode?.trim() ?? '',
      country: (postal.regionCode ?? 'US').toUpperCase().slice(0, 2),
    },
    next: action === 'ACCEPT' ? 'accept' : action === 'FIX' ? 'fix' : 'confirm',
  }
}

/** The lines printed on invoices and shown to drivers: street, the unit when there is one, then city, state and ZIP. */
export function linesOf(address: CheckedAddress): string[] {
  const place = [address.city, [address.state, address.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [address.street, address.unit, place].filter((line) => line.trim() !== '')
}

/** The same address written the same way, ignoring case, spacing and punctuation. */
export function sameLines(a: readonly string[], b: readonly string[]): boolean {
  const flat = (lines: readonly string[]) => lines.join(' ').toLocaleLowerCase().replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim()
  return flat(a) === flat(b)
}
