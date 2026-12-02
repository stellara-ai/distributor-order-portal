/** A person's channels in Supabase, kept with the server's key for the caller, whom the database checks again. */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import type { PersonChannelStore } from '../use-cases/personChannels.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))

export function createPersonChannelStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): PersonChannelStore {
  return {
    async setChannels(membershipId, channels) {
      const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
      const [place] = rowsOf('the office', placeRows, result)
      if (!place) throw new RefusedError('not_allowed')
      savedBy('Saving the person’s channels', await asServer.rpc('set_person_channels', { p_user: userId, p_via: via, p_business: place.business_id, p_member: membershipId, p_channels: channels }))
    },
  }
}
