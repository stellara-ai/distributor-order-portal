import { type AddressCheck, type AddressSuggestion, type CheckedAddress, linesOf, sameLines } from '@core/address'

/** Made-up addresses for the demo's address search: no real place or customer. */
export const prototypeAddresses: (AddressSuggestion & { address: CheckedAddress })[] = (
  [
  ['demo-1', '1450 NW 14th St', 'Miami', '33125'],
  ['demo-2', '200 Harbor Point Dr', 'Miami', '33131'],
  ['demo-3', '3100 Example Rd', 'Coral Gables', '33134'],
  ['demo-4', '880 Palm Court Ave', 'Hialeah', '33010'],
  ['demo-5', '45 Seabreeze Blvd', 'Miami Beach', '33139'],
  ] as const
).map(([id, street, city, zip]) => ({
  id,
  main: street,
  secondary: `${city}, FL, USA`,
  address: { placeId: id, street, unit: '', city, state: 'FL', zip, country: 'US' },
}))

/**
 * The demo's check: a made-up address whose street number was typed is suggested in its own form
 * (exactly as typed: taken without asking); anything else is not found.
 */
export function prototypeCheck(lines: string[]): AddressCheck {
  const typed = lines.join(' ')
  const found = prototypeAddresses.find((place) => typed.includes(place.address.street.split(' ')[0]!))
  if (!found) return { suggested: null, next: 'fix' }
  return { suggested: found.address, next: sameLines(lines, linesOf(found.address)) ? 'accept' : 'confirm' }
}
