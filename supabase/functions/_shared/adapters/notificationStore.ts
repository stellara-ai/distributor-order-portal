/**
 * A person's in-app notifications in Supabase. Only the server writes the table, so the change is
 * made with the server's key, and only on rows of the caller's own memberships.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import type { NotificationStore } from '../use-cases/notifications.ts'
import { rowsOf } from './orderTables.ts'

export function createNotificationStore({ asServer, userId }: { asServer: SupabaseClient; userId: string }): NotificationStore {
  return {
    async markRead(which) {
      const mine = rowsOf('the memberships', z.array(z.object({ id: z.string() })), await asServer.from('memberships').select('id').eq('user_id', userId).is('removed_at', null))
      if (mine.length === 0) return 0
      let change = asServer
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .in('membership_id', mine.map((row) => row.id))
        .eq('channel', 'in_app')
        .is('read_at', null)
      if (which !== 'all') change = change.in('id', which)
      const { data, error } = await change.select('id')
      if (error) throw new Error(`Marking the notifications read failed: ${error.code}`)
      return data.length
    },
  }
}
