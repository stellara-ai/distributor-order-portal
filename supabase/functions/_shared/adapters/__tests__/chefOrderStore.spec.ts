import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { noDeliveryTimes } from '../../core/delivery.ts'
import { createChefOrderStore } from '../chefOrderStore.ts'

/** Answers each table with fixed rows, whatever is asked of it. */
function person(rows: Record<string, unknown>) {
  const from = (table: string) => {
    const result = { data: rows[table], error: null }
    const chain: Record<string, unknown> = { then: (done: (value: unknown) => unknown) => Promise.resolve(result).then(done) }
    for (const step of ['select', 'eq', 'is', 'in']) chain[step] = () => chain
    chain.maybeSingle = () => Promise.resolve(result)
    return chain
  }
  return { from } as unknown as SupabaseClient
}
const server = (answer: unknown) => {
  const rpc = vi.fn<(name: string, values: unknown) => Promise<unknown>>().mockResolvedValue(answer)
  return { rpc, client: { rpc } as unknown as SupabaseClient }
}
const kitchen = {
  business_id: 'b',
  client_id: 'c',
  price_list_id: null,
  clients: { price_list_id: 'list', businesses: { time_zone: 'America/New_York', delivery_weekdays: [1, 2], delivery_times: null } },
}
const store = (rows: Record<string, unknown>, answer: unknown = { data: '1001', error: null }) => {
  const { rpc, client } = server(answer)
  return { rpc, store: createChefOrderStore({ asPerson: person(rows), asServer: client, userId: 'ana', via: 'portal' }) }
}
const order = {
  revision: 1,
  deliveryDate: '2026-11-27',
  note: '',
  lines: [{ productId: 'milk', name: { en: 'Milk', es: 'Leche' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 1250, quantity: 2000 }],
  requests: [{ id: 'r', text: 'Basil', quantity: 1000 }],
}

describe('a place to order for', () => {
  it('carries what the business decides, and who is ordering', async () => {
    const place = await store({ locations: kitchen, memberships: { name: 'Ana', email: 'ana@example.com', phone: null } }).store.place('kitchen')
    expect(place).toMatchObject({ person: { name: 'Ana', email: 'ana@example.com' }, deliveryWeekdays: [1, 2], deliveryTimes: noDeliveryTimes })
  })

  it('is none without a membership of its client, or when it cannot be read', async () => {
    expect(await store({ locations: kitchen, memberships: null }).store.place('kitchen')).toBeUndefined()
    expect(await store({ locations: null }).store.place('kitchen')).toBeUndefined()
  })
})

describe('saving', () => {
  it('saves for the person signed in, with the lines in order', async () => {
    const { store: saving, rpc } = store({})
    expect(await saving.save({ action: 'submit_order', locationId: 'kitchen', submitKey: 'key', order })).toBe('1001')
    expect(rpc.mock.calls[0]).toMatchObject([
      'save_chef_order',
      {
        p_user: 'ana',
        p_submit_key: 'key',
        p_order: {
          delivery_time: null,
          items: [
            { product_id: 'milk', unit_price_cents: 1250 },
            { id: 'r', product_id: null, name_en: 'Basil', unit_price_cents: null },
          ],
        },
      },
    ])
  })

  it.each(['not_allowed', 'stale', 'closed'])('says when the database refuses: %s', async (code) => {
    const { store: saving } = store({}, { data: null, error: { code: 'P0001', message: code } })
    await expect(saving.save({ action: 'change_order', locationId: 'kitchen', seen: 1, order })).rejects.toMatchObject({ refusal: code })
  })

  it('fails without repeating what the database said', async () => {
    const { store: saving } = store({}, { data: null, error: { code: '23505', message: 'a private detail' } })
    await expect(saving.save({ action: 'change_order', locationId: 'kitchen', seen: 1, order })).rejects.toThrow('Saving the order failed: 23505')
  })
})
