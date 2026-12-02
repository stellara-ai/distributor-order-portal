/**
 * The business's printers and its office and drivers in Supabase: read with the person's own
 * rights (the office reads them all), changed with the server's key for that person, whose place
 * in the office the database checks again. Sign-ins are made with Supabase's admin API, on the
 * server only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { personChannels } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { TeamStore } from '../use-cases/team.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const placeRows = z.array(z.object({ business_id: z.string() }))
const memberRows = z.array(z.object({ id: z.string(), user_id: z.string(), name: z.string(), email: z.string(), phone: z.string().nullable(), role_id: z.string(), channels: z.array(z.enum(personChannels)) }))
const printerRows = z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), is_default: z.boolean() }))

export function createTeamStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): TeamStore {
  async function business(): Promise<string> {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', placeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const who = async () => ({ p_user: userId, p_via: via, p_business: await business() })

  return {
    async members() {
      const id = await business()
      const result = await asPerson.from('memberships').select('id, user_id, name, email, phone, role_id, channels').eq('business_id', id).is('client_id', null).is('removed_at', null).order('name')
      return rowsOf('the office', memberRows, result).map(({ id: memberId, user_id: user, phone, role_id: roleId, ...rest }) => ({ id: memberId, ...rest, roleId, ...(phone ? { phone } : {}), you: user === userId }))
    },
    async signInFor(email) {
      const made = await asServer.auth.admin.createUser({ email, email_confirm: true })
      if (made.data.user) return made.data.user.id
      // Already has a sign-in (for another business, or from before): find it.
      for (let page = 1; page <= 20; page += 1) {
        const listed = await asServer.auth.admin.listUsers({ page, perPage: 1000 })
        if (listed.error) throw new Error(`Finding the sign-in failed: ${listed.error.message}`)
        const found = listed.data.users.find((user) => user.email?.toLowerCase() === email)
        if (found) return found.id
        if (listed.data.users.length < 1000) break
      }
      throw new Error(`Making the sign-in failed: ${made.error?.message ?? 'unknown'}`)
    },
    async addMember(member) {
      // One place per person in a business: someone who is one of a client's people stays theirs.
      const id = await business()
      const taken = await asServer.from('memberships').select('client_id').eq('business_id', id).eq('user_id', member.userId).is('removed_at', null).maybeSingle()
      if (taken.data && taken.data.client_id !== null) throw new RefusedError('invalid', 'already_member')
      const answer = await asServer.rpc('add_member', {
        ...(await who()),
        p_member_user: member.userId,
        p_role: member.roleId,
        p_name: member.name,
        p_email: member.email,
        p_phone: member.phone,
        p_language: member.language,
      })
      return z.string().parse(savedBy('Adding the person', answer))
    },
    async changeMember(change) {
      savedBy('Changing the person', await asServer.rpc('change_member', { ...(await who()), p_member: change.id, p_role: change.roleId ?? null, p_name: change.name, p_phone: change.phone, p_remove: change.remove }))
    },
    async printers() {
      const id = await business()
      const result = await asPerson.from('printers').select('id, name, email, is_default').eq('business_id', id).eq('active', true).order('name')
      return rowsOf('the printers', printerRows, result).map(({ is_default: isDefault, ...rest }) => ({ ...rest, isDefault }))
    },
    async savePrinter(printer) {
      const answer = await asServer.rpc('save_printer', { ...(await who()), p_printer: printer.id ?? null, p_name: printer.name, p_email: printer.email, p_default: printer.isDefault })
      return z.string().parse(savedBy('Saving the printer', answer))
    },
    async removePrinter(id) {
      savedBy('Removing the printer', await asServer.rpc('remove_printer', { ...(await who()), p_printer: id }))
    },
  }
}
