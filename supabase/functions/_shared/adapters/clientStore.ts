/**
 * The business's clients in Supabase: read with the office person's own rights, changed with the
 * server's key for that person, whose place in the office the database checks again. Sign-ins are
 * made with Supabase's admin API, on the server only, as for the office's own people.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { checkedAddress } from '../core/address.ts'
import { personChannels } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { ClientStore } from '../use-cases/clients.ts'
import { rowsOf, savedBy } from './orderTables.ts'
import { createTeamStore } from './teamStore.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const language = z.enum(['en', 'es'])
// A checked address the shape no longer fits reads as typed by hand, never as a failure.
const placeColumn = checkedAddress.nullable().catch(null)
const summaryRows = z.array(z.object({ id: z.string(), name: z.string(), active: z.boolean(), locations: z.array(z.object({ id: z.string() })), memberships: z.array(z.object({ id: z.string(), removed_at: z.string().nullable() })) }))
const clientRow = z.object({ id: z.string(), name: z.string(), billing_address: z.array(z.string()), billing_address_place: placeColumn, document_language: language.nullable(), active: z.boolean(), price_list_id: z.string().nullable() })
const locationRows = z.array(z.object({
  id: z.string(),
  name: z.string(),
  address: z.array(z.string()),
  address_place: placeColumn,
  active: z.boolean(),
  price_list_id: z.string().nullable(),
  location_contacts: z.array(z.object({ role: z.string(), phone: z.string().nullable(), email: z.string().nullable(), active: z.boolean() })),
  location_notification_addresses: z.array(z.object({ channel: z.string(), address: z.string() })),
}))
const peopleRows = z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), phone: z.string().nullable(), language, channels: z.array(z.enum(personChannels)), all_locations: z.boolean(), role_id: z.string(), membership_locations: z.array(z.object({ location_id: z.string(), role_id: z.string().nullable() })) }))

type Caller = { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }

/** A name already in use: the database's unique names. */
const taken = (answer: { error: { code?: string } | null }) => {
  if (answer.error?.code === '23505') throw new RefusedError('invalid', 'name_taken')
}

export function createClientStore(caller: Caller): ClientStore {
  const { asPerson, asServer, userId, via } = caller
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })

  return {
    async clients() {
      const id = await business()
      const result = await asPerson.from('clients').select('id, name, active, locations (id), memberships (id, removed_at)').eq('business_id', id).order('name')
      return rowsOf('the clients', summaryRows, result).map((row) => ({
        id: row.id,
        name: row.name,
        active: row.active,
        locations: row.locations.length,
        people: row.memberships.filter((member) => member.removed_at === null).length,
      }))
    },
    async client(clientId) {
      const id = await business()
      const found = rowsOf('the client', clientRow.nullable(), await asPerson.from('clients').select('id, name, billing_address, billing_address_place, document_language, active, price_list_id').eq('business_id', id).eq('id', clientId).maybeSingle())
      if (!found) return undefined
      const [locations, people] = await Promise.all([
        asPerson.from('locations').select('id, name, address, address_place, active, price_list_id, location_contacts (role, phone, email, active), location_notification_addresses (channel, address)').eq('client_id', clientId).order('name'),
        asPerson.from('memberships').select('id, name, email, phone, language, channels, all_locations, role_id, membership_locations (location_id, role_id)').eq('client_id', clientId).is('removed_at', null).order('name'),
      ])
      return {
        client: { id: found.id, name: found.name, billingAddress: found.billing_address, billingPlace: found.billing_address_place, language: found.document_language, active: found.active, priceListId: found.price_list_id },
        locations: rowsOf('the locations', locationRows, locations).map((row) => {
          const contact = row.location_contacts.find((item) => item.role === 'orders' && item.active)
          return {
            id: row.id,
            name: row.name,
            address: row.address,
            addressPlace: row.address_place,
            active: row.active,
            ...(contact?.phone ? { phone: contact.phone } : {}),
            ...(contact?.email ? { email: contact.email } : {}),
            notify: row.location_notification_addresses.filter((item) => item.channel === 'email').map((item) => item.address),
            priceListId: row.price_list_id,
          }
        }),
        people: rowsOf('the people', peopleRows, people).map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          ...(row.phone ? { phone: row.phone } : {}),
          language: row.language,
          channels: row.channels,
          all: row.all_locations,
          // Ordering for all of them, a row names a location only for another role there.
          locations: row.all_locations ? [] : row.membership_locations.map((place) => place.location_id),
          roleId: row.role_id,
          locationRoles: Object.fromEntries(row.membership_locations.flatMap((place) => (place.role_id ? [[place.location_id, place.role_id]] : []))),
        })),
      }
    },
    async saveClient(client) {
      const answer = await asServer.rpc('save_client', { ...(await who()), p_client: client.id ?? null, p_name: client.name, p_billing: client.billingAddress, p_billing_place: client.billingPlace, p_language: client.language, p_active: client.active })
      taken(answer)
      return z.string().parse(savedBy('Saving the client', answer))
    },
    async saveLocation(location) {
      const answer = await asServer.rpc('save_location', {
        ...(await who()),
        p_client: location.clientId,
        p_location: location.id ?? null,
        p_name: location.name,
        p_address: location.address,
        p_address_place: location.addressPlace,
        p_active: location.active,
        p_phone: location.phone,
        p_email: location.email,
        p_notify: location.notify,
      })
      taken(answer)
      return z.string().parse(savedBy('Saving the location', answer))
    },
    signInFor: (email) => createTeamStore(caller).signInFor(email),
    async addPerson(person) {
      // One place per person in a business: not also in the office, a driver, or another client's.
      const id = await business()
      const there = await asServer.from('memberships').select('client_id').eq('business_id', id).eq('user_id', person.userId).is('removed_at', null).maybeSingle()
      if (there.data && there.data.client_id !== person.clientId) throw new RefusedError('invalid', 'already_member')
      const answer = await asServer.rpc('add_client_member', {
        ...(await who()),
        p_client: person.clientId,
        p_member_user: person.userId,
        p_name: person.name,
        p_email: person.email,
        p_phone: person.phone,
        p_language: person.language,
        p_all: person.all,
        p_locations: person.locations,
      })
      return z.string().parse(savedBy('Adding the person', answer))
    },
    async changePerson(change) {
      savedBy('Changing the person', await asServer.rpc('change_client_member', { ...(await who()), p_member: change.id, p_name: change.name, p_phone: change.phone, p_all: change.all, p_locations: change.locations, p_remove: change.remove }))
    },
  }
}
