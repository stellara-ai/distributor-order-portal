/**
 * See as a customer in Supabase: the location read with the person's own rights (only their
 * business's shows), the person's office role checked for Open the office, the view recorded in the
 * audit log with the server's key.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import type { CustomerViewStore } from '../use-cases/customerView.ts'
import { rowsOf } from './orderTables.ts'

const officeRows = z.array(z.object({ id: z.string(), business_id: z.string(), roles: z.object({ permissions: z.array(z.string()) }) }))
const locationRows = z.array(z.object({ id: z.string(), name: z.string(), business_id: z.string(), client_id: z.string(), clients: z.object({ name: z.string() }) }))

export function createCustomerViewStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): CustomerViewStore {
  return {
    async startView(locationId) {
      const mine = await asPerson.from('memberships').select('id, business_id, roles!memberships_role_id_business_id_fkey (permissions)').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
      const [office] = rowsOf('the office', officeRows, mine)
      if (!office || !office.roles.permissions.includes('office.open')) return undefined
      const place = await asPerson.from('locations').select('id, name, business_id, client_id, clients (name)').eq('id', locationId).eq('business_id', office.business_id).limit(1)
      const [location] = rowsOf('the location', locationRows, place)
      if (!location) return undefined
      const { error } = await asServer.from('audit_log').insert({
        business_id: office.business_id,
        membership_id: office.id,
        via,
        action: 'see_as_customer',
        entity: 'location',
        entity_id: location.id,
        details: { client_id: location.client_id },
      })
      if (error) throw new Error(`Recording the customer view failed: ${error.code}`)
      return { locationId: location.id, locationName: location.name, clientId: location.client_id, clientName: location.clients.name }
    },
  }
}
