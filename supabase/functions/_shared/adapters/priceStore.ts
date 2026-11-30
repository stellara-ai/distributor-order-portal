/**
 * The business's price lists in Supabase: read with the office person's own rights, changed with
 * the server's key for that person, whose permission the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import type { PriceStore } from '../use-cases/priceLists.ts'
import { createProductStore } from './productStore.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const listRows = z.array(z.object({ id: z.string(), name: z.string() }))
const clientRows = z.array(z.object({ id: z.string(), name: z.string(), price_list_id: z.string().nullable() }))
const locationRows = z.array(z.object({ id: z.string(), name: z.string(), price_list_id: z.string().nullable(), clients: z.object({ name: z.string() }).nullable() }))
const itemRows = z.array(z.object({ product_id: z.string(), price_cents: z.number() }))
const defaultRow = z.object({ default_price_list_id: z.string().nullable() })

/** The server answers at most this many rows at once. */
const PAGE = 1000

export function createPriceStore(caller: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): PriceStore {
  const { asPerson, asServer, userId, via } = caller
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })

  /** Every price on a list, a page at a time. */
  async function items(listId: string) {
    const all: z.infer<typeof itemRows> = []
    for (let from = 0; ; from += PAGE) {
      const page = rowsOf('the prices', itemRows, await asPerson.from('price_list_items').select('product_id, price_cents').eq('price_list_id', listId).order('product_id').range(from, from + PAGE - 1))
      all.push(...page)
      if (page.length < PAGE) return all
    }
  }
  /** Refused because the person may not, or the list is in use, as the database said. */
  const refusedName = <T extends { error: { code?: string } | null }>(answer: T): T => {
    if (answer.error?.code === '23505') throw new RefusedError('invalid', 'name_taken')
    return answer
  }

  return {
    async lists() {
      const id = await business()
      const [lists, clients, locations, place] = await Promise.all([
        asPerson.from('price_lists').select('id, name').eq('business_id', id).order('name'),
        asPerson.from('clients').select('id, name, price_list_id').eq('business_id', id).order('name'),
        asPerson.from('locations').select('id, name, price_list_id, clients (name)').eq('business_id', id).not('price_list_id', 'is', null).order('name'),
        asPerson.from('businesses').select('default_price_list_id').eq('id', id).single(),
      ])
      const found = rowsOf('the price lists', listRows, lists)
      const counts = await Promise.all(found.map((list) => asPerson.from('price_list_items').select('product_id', { count: 'exact', head: true }).eq('price_list_id', list.id)))
      const defaultId = rowsOf('the business', defaultRow, place).default_price_list_id
      const clientsOf = rowsOf('the clients', clientRows, clients)
      const locationsOf = rowsOf('the locations', locationRows, locations)
      return found.map((list, at) => ({
        id: list.id,
        name: list.name,
        isDefault: list.id === defaultId,
        priced: counts[at]?.count ?? 0,
        clients: clientsOf.filter((client) => client.price_list_id === list.id).map(({ id: client, name }) => ({ id: client, name })),
        locations: locationsOf.filter((location) => location.price_list_id === list.id).map((location) => ({ id: location.id, name: location.name, clientName: location.clients?.name ?? '' })),
      }))
    },
    async list(listId) {
      const id = await business()
      const found = rowsOf('the price list', listRows.element.nullable(), await asPerson.from('price_lists').select('id, name').eq('business_id', id).eq('id', listId).maybeSingle())
      if (!found) return undefined
      const [prices, place] = await Promise.all([items(listId), asPerson.from('businesses').select('default_price_list_id').eq('id', id).single()])
      return { id: found.id, name: found.name, isDefault: rowsOf('the business', defaultRow, place).default_price_list_id === found.id, prices: Object.fromEntries(prices.map((row) => [row.product_id, row.price_cents])) }
    },
    products: async () => (await createProductStore(caller).book()).products,
    async saveList(list) {
      const answer = refusedName(await asServer.rpc('save_price_list', { ...(await who()), p_list: list.id ?? null, p_name: list.name, p_copy_from: list.copyFrom ?? null, p_default: list.isDefault }))
      return z.string().parse(savedBy('Saving the price list', answer))
    },
    async removeList(listId) {
      savedBy('Removing the price list', await asServer.rpc('remove_price_list', { ...(await who()), p_list: listId }))
    },
    async setPrices(listId, changes) {
      const answer = await asServer.rpc('set_prices', { ...(await who()), p_list: listId, p_changes: changes.map((change) => ({ product_id: change.productId, price_cents: change.price })) })
      savedBy('Saving the prices', answer)
    },
    async assign(target, listId) {
      const answer = await asServer.rpc('assign_price_list', { ...(await who()), p_client: 'clientId' in target ? target.clientId : null, p_location: 'locationId' in target ? target.locationId : null, p_list: listId })
      savedBy('Giving out the price list', answer)
    },
  }
}
