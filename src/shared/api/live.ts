import { api } from './client'

/**
 * The live line to the database (Supabase Realtime, a WebSocket): calls `changed` when a row of
 * the table that this person may read (its row-level security decides what reaches them) is
 * added, or also changed with `'*'`, and again each time the line comes back after dropping,
 * since changes meanwhile were missed. Only a doorbell: the screen still fetches the data, on its
 * own slow timer too, since a line can drop without saying so. Gives the way to stop.
 */
export function onRowsChanged(table: string, changed: () => void, event: 'INSERT' | '*' = '*'): () => void {
  let joined = false
  const channel = api()
    .channel(`live:${table}:${crypto.randomUUID()}`)
    .on('postgres_changes', { event, schema: 'public', table }, () => changed())
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return
      if (joined) changed()
      joined = true
    })
  return () => void api().removeChannel(channel)
}
