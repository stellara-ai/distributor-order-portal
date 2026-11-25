import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

/** The one client every feature's `data/` talks through. Made at first use, so a screen that needs no data needs no connection. */
export function api(): SupabaseClient {
  if (!client) {
    const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env
    // The app checks its settings before it starts, so this is never reached in a running app.
    if (!url || !key) throw new Error('The Supabase settings are missing.')
    client = createClient(url, key)
  }
  return client
}
