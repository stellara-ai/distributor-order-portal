/**
 * A person's own in-app notifications: marking them read, from the list or by an AI agent ("mark
 * them all read"). Reading the list needs no use case: row-level security shows each person only
 * their own.
 */

import * as z from 'zod'

import { parsed } from './chefOrders.ts'

export interface NotificationStore {
  /** Marks the caller's own unread in-app notifications read: these, or all. Gives how many changed. */
  markRead(which: string[] | 'all'): Promise<number>
}

const input = z.union([z.object({ ids: z.array(z.uuid()).min(1).max(200) }), z.object({ all: z.literal(true) })])

/** Safe to call again: one already read stays as it was. */
export async function markRead(store: NotificationStore, raw: unknown): Promise<{ marked: number }> {
  const asked = parsed(input, raw)
  return { marked: await store.markRead('ids' in asked ? asked.ids : 'all') }
}
