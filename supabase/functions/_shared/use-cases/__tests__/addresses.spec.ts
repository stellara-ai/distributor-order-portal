import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { type AddressLookup, checkAddress, type LookupAllowance, pickAddress, suggestAddresses } from '../addresses.ts'

const session = '0b8f3c1e-2a4d-4c6e-9f10-1a2b3c4d5e6f'
const refusal = (failure: unknown) => (failure instanceof RefusedError ? failure.refusal : failure)
// Invented places only.
const place = {
  id: 'place-1',
  addressComponents: [
    { longText: '100', types: ['street_number'] },
    { longText: 'Example Road', shortText: 'Example Rd', types: ['route'] },
    { longText: 'Coral Gables', types: ['locality'] },
    { longText: 'Florida', shortText: 'FL', types: ['administrative_area_level_1'] },
    { longText: '33100', types: ['postal_code'] },
    { longText: 'United States', shortText: 'US', types: ['country'] },
  ],
}

function lookup(overrides: Partial<AddressLookup> = {}): AddressLookup {
  return {
    suggest: vi.fn(async () => [{ id: 'place-1', main: '100 Example Rd', secondary: 'Coral Gables, FL, USA' }]),
    place: vi.fn(async () => place),
    validate: vi.fn(async () => ({
      verdict: { possibleNextAction: 'CONFIRM', validationGranularity: 'PREMISE' },
      address: { postalAddress: { regionCode: 'US', postalCode: '33100', administrativeArea: 'FL', locality: 'Coral Gables', addressLines: ['100 Example Rd'] } },
      geocode: { placeId: 'place-1' },
    })),
    ...overrides,
  }
}
const open: LookupAllowance = { take: async () => true }
const spent: LookupAllowance = { take: async () => false }

describe('finding an address', () => {
  it('lists Google’s suggestions for what was typed, in the screen’s language', async () => {
    const google = lookup()
    const found = await suggestAddresses(google, open, { text: '100 Exam', session, language: 'es' })
    expect(found).toEqual({ status: 'ok', result: [{ id: 'place-1', main: '100 Example Rd', secondary: 'Coral Gables, FL, USA' }] })
    expect(google.suggest).toHaveBeenCalledWith('100 Exam', session, 'es')
  })

  it('does not ask Google once the day’s lookups are spent', async () => {
    const google = lookup()
    expect(await suggestAddresses(google, spent, { text: '100 Exam', session, language: 'en' })).toEqual({ status: 'limit' })
    expect(await pickAddress(google, spent, { placeId: 'place-1', session, language: 'en' })).toEqual({ status: 'limit' })
    expect(google.suggest).not.toHaveBeenCalled()
    expect(google.place).not.toHaveBeenCalled()
  })

  it('answers that Google is unavailable instead of failing, so the address can be typed', async () => {
    const google = lookup({ suggest: async () => Promise.reject(new Error('503')) })
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await suggestAddresses(google, open, { text: '100 Exam', session, language: 'en' })).toEqual({ status: 'unavailable' })
  })

  it('refuses too little to search on, or a session that is not a fresh token', async () => {
    expect(await suggestAddresses(lookup(), open, { text: 'ab', session, language: 'en' }).catch(refusal)).toBe('invalid')
    expect(await suggestAddresses(lookup(), open, { text: '100 Exam', session: 'same-every-time', language: 'en' }).catch(refusal)).toBe('invalid')
  })

  it('checks the picked place, and says when it is not a street address', async () => {
    expect(await pickAddress(lookup(), open, { placeId: 'place-1', session, language: 'en' })).toEqual({
      status: 'ok',
      result: { placeId: 'place-1', street: '100 Example Rd', unit: '', city: 'Coral Gables', state: 'FL', zip: '33100', country: 'US' },
    })
    const city = lookup({ place: async () => ({ ...place, addressComponents: place.addressComponents.slice(2) }) })
    expect(await pickAddress(city, open, { placeId: 'place-1', session, language: 'en' })).toEqual({ status: 'ok', result: null })
  })

  it('refuses whoever may not change addresses', async () => {
    const closed: LookupAllowance = { take: async () => Promise.reject(new RefusedError('not_allowed')) }
    expect(await suggestAddresses(lookup(), closed, { text: '100 Exam', session, language: 'en' }).catch(refusal)).toBe('not_allowed')
  })

  it('checks a typed address and gives Google’s form of it, its empty lines dropped', async () => {
    const google = lookup()
    expect(await checkAddress(google, open, { lines: ['100 exmple rd', '', 'coral gables'] })).toEqual({
      status: 'ok',
      result: { suggested: { placeId: 'place-1', street: '100 Example Rd', unit: '', city: 'Coral Gables', state: 'FL', zip: '33100', country: 'US' }, next: 'confirm' },
    })
    expect(google.validate).toHaveBeenCalledWith(['100 exmple rd', 'coral gables'])
  })

  it('checks nothing without a line, and nothing past the day’s cap', async () => {
    expect(await checkAddress(lookup(), open, { lines: ['  '] }).catch(refusal)).toBe('invalid')
    expect(await checkAddress(lookup(), spent, { lines: ['100 Example Rd'] })).toEqual({ status: 'limit' })
  })
})
