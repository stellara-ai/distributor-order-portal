/**
 * The office's clients (task 1.11): each client with its billing address and document language,
 * its locations (address, the phone and email the office calls, and the emails that also hear of
 * its orders), and its people, who sign in to order for all of its locations or the ones listed.
 * From Negocio, Clientes, or by an AI agent ("add Bayfront hotel with its banquet location",
 * "give Ana the two hospital cafeterias"). The database checks again that the office is asking.
 */

import * as z from 'zod'

import { optionalPhone } from '../core/phone.ts'
import { type CheckedAddress, checkedAddress } from '../core/address.ts'
import type { PersonChannel } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

export interface ClientSummary {
  id: string
  name: string
  active: boolean
  locations: number
  people: number
}

export interface ClientDetail {
  /** `priceListId`: the list the client orders at; a location's own, when it differs. */
  /** `billingPlace`, `addressPlace`: the address checked against Google, or null when typed by hand. */
  client: { id: string; name: string; billingAddress: string[]; billingPlace: CheckedAddress | null; language: 'en' | 'es' | null; active: boolean; priceListId: string | null }
  locations: { id: string; name: string; address: string[]; addressPlace: CheckedAddress | null; active: boolean; phone?: string; email?: string; notify: string[]; priceListId: string | null }[]
  people: { id: string; name: string; email: string; phone?: string; language: 'en' | 'es'; channels: PersonChannel[]; all: boolean; locations: string[]; roleId: string; locationRoles: Record<string, string> }[]
}

export interface ClientStore {
  clients(): Promise<ClientSummary[]>
  /** None when the client is not the business's. */
  client(id: string): Promise<ClientDetail | undefined>
  /** Gives the client's id. Refuses a name another client has. */
  saveClient(client: { id?: string; name: string; billingAddress: string[]; billingPlace: CheckedAddress | null; language: 'en' | 'es' | null; active: boolean }): Promise<string>
  /** Gives the location's id. Refuses a name another location of the client has. */
  saveLocation(location: { clientId: string; id?: string; name: string; address: string[]; addressPlace: CheckedAddress | null; active: boolean; phone: string; email: string; notify: string[] }): Promise<string>
  /** The sign-in for this email, made if there is none. Gives its user id. */
  signInFor(email: string): Promise<string>
  /** Refuses someone already in the business in another role or for another client. */
  addPerson(person: { clientId: string; userId: string; name: string; email: string; phone: string; language: 'en' | 'es'; all: boolean; locations: string[] }): Promise<string>
  changePerson(change: { id: string; name: string; phone: string; all: boolean; locations: string[]; remove: boolean }): Promise<void>
}

const id = z.uuid()
const line = z.string().trim().max(120)
const lines = z.array(line).max(3).transform((given) => given.filter((text) => text.length > 0))
const name = z.string().trim().min(1).max(120)
const phone = optionalPhone
const email = z.email().max(254)

const place = checkedAddress.nullable().default(null)
const clientInput = z.object({ id: id.optional(), name, billingAddress: lines.default([]), billingPlace: place, language: z.enum(['en', 'es']).nullable().default(null), active: z.boolean().default(true) })
const locationInput = z.object({
  clientId: id,
  id: id.optional(),
  name,
  address: lines.default([]),
  addressPlace: place,
  active: z.boolean().default(true),
  phone,
  email: z.union([email, z.literal('')]).default(''),
  notify: z.array(email).max(10).default([]),
})
const placesInput = { all: z.boolean(), locations: z.array(id).max(500).default([]) }
const personInput = z.object({ clientId: id, name: z.string().trim().min(1).max(80), email, phone, language: z.enum(['en', 'es']).default('es'), ...placesInput })
const changeInput = z.object({ id, name: z.string().trim().min(1).max(80), phone, ...placesInput, remove: z.boolean().default(false) })

/** Someone with some locations must have one at least. */
const somewhere = (places: { all: boolean; locations: string[] }) => {
  if (!places.all && places.locations.length === 0) throw new RefusedError('invalid')
}

export const listClients = (store: ClientStore): Promise<ClientSummary[]> => store.clients()

export async function clientDetail(store: ClientStore, raw: unknown): Promise<ClientDetail> {
  const { id: client } = parsed(z.object({ id }), raw)
  const found = await store.client(client)
  if (!found) throw new RefusedError('not_allowed')
  return found
}

/** A new client, or one renamed, readdressed, given a document language, or set inactive. */
export async function saveClient(store: ClientStore, raw: unknown): Promise<{ id: string }> {
  const client = parsed(clientInput, raw)
  return { id: await store.saveClient({ ...(client.id ? { id: client.id } : {}), name: client.name, billingAddress: client.billingAddress, billingPlace: client.billingPlace, language: client.language, active: client.active }) }
}

/** A new location of a client, or one changed, with the phone and email the office calls and the emails that also hear of its orders. */
export async function saveLocation(store: ClientStore, raw: unknown): Promise<{ id: string }> {
  const location = parsed(locationInput, raw)
  const notify = [...new Set(location.notify.map((address) => address.toLowerCase()))]
  return { id: await store.saveLocation({ ...location, ...(location.id ? { id: location.id } : {}), email: location.email.toLowerCase(), notify }) }
}

/** One of a client's people, with a sign-in they can use straight away: all of its locations, or those listed. Doing it again gives the same person. */
export async function inviteCustomer(store: ClientStore, raw: unknown): Promise<{ id: string }> {
  const person = parsed(personInput, raw)
  somewhere(person)
  const address = person.email.toLowerCase()
  const userId = await store.signInFor(address)
  return { id: await store.addPerson({ ...person, email: address, userId, locations: [...new Set(person.locations)] }) }
}

/** Changes one of a client's people: name, phone, their locations, or takes them out, which ends their access at once. */
export async function changeCustomer(store: ClientStore, raw: unknown): Promise<{ id: string }> {
  const change = parsed(changeInput, raw)
  if (!change.remove) somewhere(change)
  await store.changePerson({ ...change, locations: [...new Set(change.locations)] })
  return { id: change.id }
}
