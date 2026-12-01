import type { AddressCheck, AddressSuggestion, CheckedAddress, LookupAnswer } from '@core/address'

/** A typed address checked against Google; and Google's suggestions while a place's name is typed, the picked one checked, each search one session. */
export interface AddressFinder {
  check(lines: string[]): Promise<LookupAnswer<AddressCheck>>
  suggest(text: string): Promise<LookupAnswer<AddressSuggestion[]>>
  /** Ends the search: the next one starts a fresh session. */
  pick(placeId: string): Promise<LookupAnswer<CheckedAddress | null>>
  /** A search left without a pick; the next one starts a fresh session. */
  restart(): void
}
