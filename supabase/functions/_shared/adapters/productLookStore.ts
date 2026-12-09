/** The person's List or Pictures, kept on their memberships with the server's key for that person alone. */
import type { SupabaseClient } from '@supabase/supabase-js'

import type { ProductLookStore } from '../use-cases/productLook.ts'

export function createProductLookStore({ asServer, userId }: { asServer: SupabaseClient; userId: string }): ProductLookStore {
  return {
    async setProductLook(look) {
      const { data, error } = await asServer.from('memberships').update({ product_look: look }).eq('user_id', userId).is('removed_at', null).select('id')
      if (error) throw new Error(`Saving list or pictures failed: ${error.code}`)
      return data.length
    },
  }
}
