import type { CheckedAddress } from '@core/address'
import type { PersonChannel } from '@core/notifications'

/** A client in the list: how many locations and people it has. */
export interface ClientSummary {
  id: string
  name: string
  active: boolean
  locations: number
  people: number
}

export interface ClientLocation {
  id: string
  name: string
  address: string[]
  /** The address checked against Google; null when typed by hand. */
  addressPlace?: CheckedAddress | null
  active: boolean
  /** The phone and email the office calls. */
  phone?: string
  email?: string
  /** Emails that also hear of its orders. */
  notify: string[]
  /** Its own price list, when it differs from its client's. */
  priceListId?: string | null
}

export interface ClientPerson {
  id: string
  name: string
  email: string
  phone?: string
  language: 'en' | 'es'
  /** The channels the office offers them; in-app is everyone's. */
  channels: PersonChannel[]
  /** All of the client's locations, or those listed. */
  all: boolean
  locations: string[]
  /** Their role, which says what they may do. */
  roleId: string
  /** Another role at some of their locations, by location. */
  locationRoles: Record<string, string>
}

/** A client's person's role, and another at some of their locations, as chosen on their form. */
export interface PersonRoleChoice {
  roleId: string
  locationRoles: Record<string, string>
}

/** One client's page: its own details, its locations and its people. */
export interface ClientDetail {
  /** `priceListId`: the list the client orders at. */
  client: { id: string; name: string; billingAddress: string[]; billingPlace?: CheckedAddress | null; language: 'en' | 'es' | null; active: boolean; priceListId?: string | null }
  locations: ClientLocation[]
  people: ClientPerson[]
}

/** One change to a client, as the office makes it. */
export type ClientChange =
  | { kind: 'client'; id?: string; name: string; billingAddress: string[]; billingPlace: CheckedAddress | null; language: 'en' | 'es' | null; active: boolean }
  | { kind: 'location'; clientId: string; id?: string; name: string; address: string[]; addressPlace: CheckedAddress | null; active: boolean; phone: string; email: string; notify: string[] }
  | { kind: 'invite'; clientId: string; name: string; email: string; phone: string; language: 'en' | 'es'; all: boolean; locations: string[]; channels: PersonChannel[] }
  | { kind: 'person'; id: string; name: string; phone: string; all: boolean; locations: string[]; channels?: PersonChannel[]; remove: boolean }
