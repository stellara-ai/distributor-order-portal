import { describe, expect, it } from 'vitest'

import { orderFrom, orderRow } from '../orderRows.ts'

const item = {
  id: 'row-1',
  position: 0,
  product_id: 'milk' as string | null,
  name_en: 'Milk',
  name_es: 'Leche',
  unit_en: 'Case',
  unit_es: 'Caja',
  quantity: 2000,
  unit_price_cents: 1250 as number | null,
  original_quantity: null as number | null,
  removal_reason: null as string | null,
  changed_at: null as string | null,
  added_at: null as string | null,
  substitutes: null as string | null,
}
const row = {
  reference: '1001',
  location_id: 'kitchen',
  status: 'sent',
  placed_by_name: 'Ana',
  placed_by_email: 'ana@example.com',
  placed_by_phone: null as string | null,
  sent_at: '2026-11-25T15:00:00+00:00',
  delivery_date: '2026-11-26',
  moved_from: null as string | null,
  moved_at: null as string | null,
  delivery_time: null as unknown,
  note: '',
  revision: 1,
  chef_change: null as unknown,
  cancel_request: null as unknown,
  confirmed_at: null as string | null,
  undo_until: null as string | null,
  delivered_at: null as string | null,
  order_items: [item],
}
const read = (changes: Partial<typeof row> & { invoices?: object[]; deliveries?: object[] }) => orderFrom(orderRow.parse({ ...row, ...changes }))

describe('reading an order', () => {
  it('leaves out what the order does not have', () => {
    expect(read({})).toEqual({
      reference: '1001',
      locationId: 'kitchen',
      placedBy: { name: 'Ana', email: 'ana@example.com' },
      sentAt: '2026-11-25T15:00:00+00:00',
      deliveryDate: '2026-11-26',
      status: 'sent',
      revision: 1,
      note: '',
      lines: [{ productId: 'milk', name: { en: 'Milk', es: 'Leche' }, unit: { en: 'Case', es: 'Caja' }, unitPrice: 1250, quantity: 2000 }],
      requests: [],
    })
  })

  it('keeps the lines in their order, and reads one without a product as a request', () => {
    const order = read({
      order_items: [
        { ...item, id: 'row-3', position: 2, product_id: null, name_en: 'Basil', name_es: 'Basil', unit_price_cents: null },
        { ...item, id: 'row-2', position: 1, product_id: 'eggs' },
        item,
      ],
    })
    expect(order.lines.map((line) => line.productId)).toEqual(['milk', 'eggs'])
    expect(order.requests).toEqual([{ id: 'row-3', text: 'Basil', quantity: 2000, unitPrice: null }])
  })

  it('reads what the office changed, removed and sent instead', () => {
    const at = '2026-11-25T16:00:00+00:00'
    const order = read({
      order_items: [
        { ...item, quantity: 0, original_quantity: 2000, removal_reason: 'substitution', changed_at: at },
        { ...item, id: 'row-2', position: 1, product_id: 'oat', added_at: at, substitutes: 'row-1' },
        { ...item, id: 'row-3', position: 2, product_id: null, added_at: at, substitutes: 'row-4' },
        { ...item, id: 'row-4', position: 3, product_id: null, quantity: 0, original_quantity: 1000, removal_reason: 'substitution', changed_at: at },
      ],
    })
    expect(order.lines[0]?.change).toEqual({ originalQuantity: 2000, reason: 'substitution', changedAt: at })
    // A product line is named by its product, a request by its own id.
    expect(order.lines[1]?.added).toEqual({ at, substitutes: 'milk' })
    expect(order.requests[0]?.added).toEqual({ at, substitutes: 'row-4' })
  })

  it('reads the day moved, the time asked for, the change and the cancel request', () => {
    const before = { deliveryDate: '2026-11-26', note: '', lines: [], requests: [] }
    const order = read({
      moved_from: '2026-11-26',
      moved_at: '2026-11-25T16:00:00+00:00',
      delivery_time: { kind: 'exact', at: '09:30' },
      chef_change: { at: '2026-11-25T17:00:00Z', by: 'Ana', before },
      cancel_request: { at: '2026-11-25T18:00:00Z', by: 'Ana' },
    })
    expect(order).toMatchObject({
      moved: { from: '2026-11-26', at: '2026-11-25T16:00:00+00:00' },
      deliveryTime: { kind: 'exact', at: '09:30' },
      chefChange: { by: 'Ana', before },
      cancelRequest: { by: 'Ana' },
    })
  })

  it('reads the invoice made here, and the copy with the latest signature', () => {
    const invoice = { number: '7', status: 'issued', imported: false, pdf_path: 'r1.pdf' }
    const delivery = { outcome: 'all_received', signer_name: 'Ana', signed_at: '2026-11-26T15:00:00Z', signature_path: 's.png', signed_pdf_path: 'signed-2.pdf', by_client: true, delivery_items: [] }
    const early = { ...delivery, outcome: 'signed_early', signed_at: '2026-11-25T15:00:00Z', signed_pdf_path: 'signed-1.pdf' }
    expect(read({ status: 'confirmed', invoices: [invoice] }).invoice).toEqual({ number: '7', path: 'r1.pdf' })
    expect(read({ status: 'delivered', invoices: [invoice], deliveries: [delivery, early] }).invoice).toEqual({ number: '7', path: 'signed-2.pdf' })
    // Signed, its copy not drawn yet.
    expect(read({ status: 'confirmed', invoices: [invoice], deliveries: [{ ...early, signed_pdf_path: null }] }).invoice).toEqual({ number: '7', path: 'r1.pdf' })
  })

  it('says an invoice is coming once the order is invoiced, until its PDF is kept', () => {
    const invoice = { number: '7', status: 'issued', imported: false, pdf_path: null }
    expect(read({ status: 'confirmed', invoices: [] }).invoice).toBe('coming')
    expect(read({ status: 'confirmed', invoices: [invoice] }).invoice).toBe('coming')
    expect(read({ status: 'sent', invoices: [] }).invoice).toBeUndefined()
    expect(read({ status: 'delivered', invoices: [{ ...invoice, imported: true }] }).invoice).toBeUndefined()
    expect(read({ status: 'confirmed' }).invoice).toBeUndefined()
  })

  it('refuses a status it does not know', () => {
    expect(() => read({ status: 'lost' })).toThrow()
  })
})
