/**
 * The business's roles in Supabase: read with the person's own rights, changed with the server's
 * key for that person, whose permission the database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { isPermission, type Permission, readyRoles } from '../core/permissions.ts'
import type { RoleStore } from '../use-cases/roles.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const roleRows = z.array(z.object({
  id: z.string(),
  ready: z.enum(Object.keys(readyRoles) as [keyof typeof readyRoles, ...(keyof typeof readyRoles)[]]).nullable(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  permissions: z.array(z.string()),
}))
const holderRows = z.array(z.object({ role_id: z.string() }))
const officeRows = z.array(z.object({ business_id: z.string(), roles: z.object({ permissions: z.array(z.string()) }) }))

export function createRoleStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): RoleStore {
  /** The person's one business. */
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the business', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  /** The person's business, only when they may open the office: a customer's people never list its roles (owner, 2026-12-06). */
  async function officeBusiness(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id, roles!memberships_role_id_business_id_fkey (permissions)').eq('user_id', userId).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the business', officeRows, result)
    if (!place || !place.roles.permissions.includes('office.open')) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })

  return {
    async roles() {
      const id = await officeBusiness()
      const [roles, members, places] = await Promise.all([
        asServer.from('roles').select('id, ready, name, description, permissions').eq('business_id', id).order('created_at'),
        asServer.from('memberships').select('role_id').eq('business_id', id).is('removed_at', null),
        asServer.from('membership_locations').select('role_id').eq('business_id', id).not('role_id', 'is', null),
      ])
      const held = [...rowsOf('the people', holderRows, members), ...rowsOf('the locations', holderRows, places)]
      return rowsOf('the roles', roleRows, roles).map((row) => ({
        id: row.id,
        ...(row.ready ? { ready: row.ready } : {}),
        ...(row.name ? { name: row.name } : {}),
        ...(row.description ? { description: row.description } : {}),
        permissions: row.permissions.filter(isPermission) as Permission[],
        people: held.filter((holder) => holder.role_id === row.id).length,
      }))
    },
    async saveRole(role) {
      const answer = await asServer.rpc('save_role', { ...(await who()), p_role: role.id ?? null, p_name: role.name ?? null, p_description: role.description ?? null, p_permissions: role.permissions })
      if (answer.error?.code === '23505') throw new RefusedError('invalid', 'name_taken')
      return z.string().parse(savedBy('Saving the role', answer))
    },
    async removeRole(id) {
      savedBy('Removing the role', await asServer.rpc('remove_role', { ...(await who()), p_role: id }))
    },
    async setMemberRole(memberId, roleId) {
      savedBy('Giving the role', await asServer.rpc('set_member_role', { ...(await who()), p_member: memberId, p_role: roleId }))
    },
    async setLocationRole(memberId, locationId, roleId) {
      savedBy('Giving the role at the location', await asServer.rpc('set_location_role', { ...(await who()), p_member: memberId, p_location: locationId, p_role: roleId }))
    },
  }
}
