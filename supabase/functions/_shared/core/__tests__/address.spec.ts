import { describe, expect, it } from 'vitest'

import { addressFromGoogle, addressFromValidation, checkedAddress, type GooglePlace, linesOf, sameLines, type ValidationResult } from '../address.ts'

// Invented places in Google's shapes: no real customer's address.
const place: GooglePlace = {
  id: 'place-1',
  addressComponents: [
    { longText: '100', shortText: '100', types: ['street_number'] },
    { longText: 'Example Road', shortText: 'Example Rd', types: ['route'] },
    { longText: 'Coral Gables', shortText: 'Coral Gables', types: ['locality', 'political'] },
    { longText: 'Florida', shortText: 'FL', types: ['administrative_area_level_1', 'political'] },
    { longText: '33100', shortText: '33100', types: ['postal_code'] },
    { longText: 'United States', shortText: 'US', types: ['country', 'political'] },
  ],
}
const checked = { placeId: 'place-1', street: '100 Example Rd', unit: '', city: 'Coral Gables', state: 'FL', zip: '33100', country: 'US' }

const validation = (overrides: { action?: string; granularity?: string; lines?: string[]; placeId?: string } = {}): ValidationResult => ({
  verdict: { possibleNextAction: overrides.action ?? 'CONFIRM', validationGranularity: overrides.granularity ?? 'PREMISE' },
  address: { postalAddress: { regionCode: 'US', postalCode: '33100-1234', administrativeArea: 'FL', locality: 'Coral Gables', addressLines: overrides.lines ?? ['100 Example Rd'] } },
  geocode: { placeId: overrides.placeId ?? 'place-1' },
})

describe('a place found by name', () => {
  it('keeps the street with its short road name, the city, state and ZIP, and no coordinates', () => {
    expect(addressFromGoogle(place)).toEqual(checked)
  })

  it('is not an address to deliver to without a street number, a road or a city', () => {
    const without = (type: string) => ({ ...place, addressComponents: place.addressComponents.filter((component) => !component.types.includes(type)) })
    expect(addressFromGoogle(without('street_number'))).toBeUndefined()
    expect(addressFromGoogle(without('route'))).toBeUndefined()
    expect(addressFromGoogle(without('locality'))).toBeUndefined()
  })

  it('takes a neighborhood or postal town when Google gives no city', () => {
    const borough = { ...place, addressComponents: place.addressComponents.map((component) => (component.types.includes('locality') ? { ...component, types: ['sublocality_level_1'] } : component)) }
    expect(addressFromGoogle(borough)?.city).toBe('Coral Gables')
  })
})

describe('a typed address checked', () => {
  it('suggests Google’s form of it, the unit kept, and asks the office to look', () => {
    expect(addressFromValidation(validation({ lines: ['100 Example Rd', 'Ste 4'] }))).toEqual({ suggested: { ...checked, unit: 'Ste 4', zip: '33100-1234' }, next: 'confirm' })
  })

  it('takes it without asking when Google is sure, and asks for a fix when it is not', () => {
    expect(addressFromValidation(validation({ action: 'ACCEPT' })).next).toBe('accept')
    expect(addressFromValidation(validation({ action: 'CONFIRM_ADD_SUBPREMISES' })).next).toBe('confirm')
    expect(addressFromValidation(validation({ action: 'FIX' })).next).toBe('fix')
  })

  it('suggests nothing coarser than a building, or without a place id', () => {
    expect(addressFromValidation(validation({ granularity: 'ROUTE' }))).toEqual({ suggested: null, next: 'fix' })
    expect(addressFromValidation(validation({ granularity: 'OTHER' }))).toEqual({ suggested: null, next: 'fix' })
    expect(addressFromValidation({ ...validation(), geocode: {} })).toEqual({ suggested: null, next: 'fix' })
  })
})

describe('the lines of an address', () => {
  it('print as a street line and a city line, with the unit between when there is one', () => {
    expect(linesOf(checked)).toEqual(['100 Example Rd', 'Coral Gables, FL 33100'])
    expect(linesOf({ ...checked, unit: 'Ste 200' })).toEqual(['100 Example Rd', 'Ste 200', 'Coral Gables, FL 33100'])
  })

  it('are the same address whatever the case, spacing and punctuation', () => {
    expect(sameLines(['100 EXAMPLE RD', 'coral gables FL 33100'], ['100 Example Rd', 'Coral Gables, FL 33100'])).toBe(true)
    expect(sameLines(['100 Exmple Rd'], ['100 Example Rd'])).toBe(false)
  })

  it('refuse checked parts that do not hold together', () => {
    expect(checkedAddress.safeParse(checked).success).toBe(true)
    expect(checkedAddress.safeParse({ ...checked, street: ' ' }).success).toBe(false)
    expect(checkedAddress.safeParse({ ...checked, lat: 25 }).success).toBe(false)
  })
})
