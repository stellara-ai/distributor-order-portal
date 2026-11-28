import { api } from './client'

/**
 * The live line to the database (Supabase Realtime, a WebSocket): calls `changed` when a row is
 * added to the table that this person may read (its row-level security decides what reaches
 * them), and again each time the line comes back after dropping, since rows added meanwhile
 * were missed. Only a doorbell: the screen still fetches the data, on its own timer too, since
 * a line can drop without saying so. Gives the way to stop.
 */
export function onRowsAdded(table: string, changed: () => void): () => void {
  let joined = false
  const channel = api()
    .channel(`live:${table}:${crypto.randomUUID()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table }, () => changed())
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return
      if (joined) changed()
      joined = true
    })
  return () => void api().removeChannel(channel)
}
