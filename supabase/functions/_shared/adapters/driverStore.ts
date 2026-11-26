/**
 * The driver's actions in Supabase, saved with the server's key, always for the person calling,
 * whose place in the business (office or driver) the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import type { DriverStore } from '../use-cases/driving.ts'
import { readOrder, rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))

export function createDriverStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): DriverStore {
  /** The person's first business where they drive or work in the office, as the screens open it. */
  async function business(): Promise<string> {
    const result = await asPerson
      .from('memberships')
      .select('business_id')
      .eq('user_id', userId)
      .in('role', ['admin', 'driver'])
      .is('removed_at', null)
      .order('created_at')
      .limit(1)
    const [place] = rowsOf('the business', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }

  return {
    async setLoaded(items, loaded) {
      const answer = await asServer.rpc('set_loaded', { p_user: userId, p_business: await business(), p_items: items, p_loaded: loaded })
      return z.number().parse(savedBy('Loading the truck', answer))
    },
    order: async (reference) => readOrder(asPerson, { business_id: await business(), reference }),
    async setStopOrder(day, locations) {
      savedBy('Saving the stop order', await asServer.rpc('set_stop_order', { p_user: userId, p_business: await business(), p_day: day, p_locations: locations }))
    },
    async invoice(reference, revision) {
      const answer = await asServer.rpc('confirm_order', { p_user: userId, p_via: via, p_business: await business(), p_reference: reference, p_seen_revision: revision })
      savedBy('Invoicing the order', answer)
    },
  }
}
