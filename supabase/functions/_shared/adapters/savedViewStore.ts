/** Saved views in Supabase, kept with the server's key for the caller, whom the database checks again. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import type { SavedViewStore } from '../use-cases/savedViews.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))

export function createSavedViewStore({ asPerson, asServer, userId }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string }): SavedViewStore {
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  return {
    async save({ id, name, search, shared }) {
      savedBy('Saving the view', await asServer.rpc('save_view', { p_user: userId, p_business: await business(), p_id: id, p_name: name, p_search: search, p_shared: shared }))
    },
    async remove(id) {
      savedBy('Removing the view', await asServer.rpc('remove_view', { p_user: userId, p_business: await business(), p_id: id }))
    },
    async setBar(views) {
      savedBy('Saving the views bar', await asServer.rpc('set_view_bar', { p_user: userId, p_business: await business(), p_views: views }))
    },
  }
}
