import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { createNotifyStore } from '../notifyStore.ts'

const due = (id: string, payload: Record<string, unknown>) => ({
  id,
  business_id: '00000000-0000-4000-8000-000000000001',
  channel: 'sms',
  address: '+15555550123',
  membership_id: null,
  language: 'en',
  payload,
  attempts: 1,
})

function serverWith(rows: unknown[]) {
  const setAside: { id: unknown; change: unknown }[] = []
  const server = {
    rpc: vi.fn(async () => ({ data: rows, error: null })),
    from: vi.fn(() => ({
      update: (change: unknown) => ({
        eq: (_column: string, id: unknown) => ({
          eq: async () => {
            setAside.push({ id, change })
            return { error: null }
          },
        }),
      }),
    })),
  }
  return { server: server as unknown as SupabaseClient, setAside }
}

describe('claiming what is due', () => {
  it('sets aside a notice that does not fit, and still gives the others to send', async () => {
    const good = due('good', { title: 'Order 1057 confirmed', body: 'Confirmed', reference: '1057', place: 'Kitchen' })
    const bad = due('bad', { title: 'Order 1057 confirmed', body: 'Confirmed' })
    const { server, setAside } = serverWith([bad, good])

    const claimed = await createNotifyStore(server).claim()

    expect(claimed.map((notice) => notice.id)).toEqual(['good'])
    expect(setAside).toHaveLength(1)
    expect(setAside[0]?.id).toBe('bad')
    expect(setAside[0]?.change).toMatchObject({ status: 'skipped', error: expect.stringContaining('payload.reference') })
  })
})
