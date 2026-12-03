import * as z from 'zod'

/** One line of the order as a step left it, as the database keeps it. */
const snapshotItem = z.object({
  id: z.string(),
  product_id: z.string().nullable(),
  name_en: z.string(),
  name_es: z.string(),
  quantity: z.number(),
  unit_price_cents: z.number().nullable(),
  removal_reason: z.string().nullable(),
  substitutes: z.string().nullable(),
})

/** The order as one step left it: kept on every audit record from 2026-11-26 on. */
export const orderSnapshot = z.object({
  status: z.string(),
  delivery_date: z.string(),
  delivery_time: z.unknown().nullable(),
  note: z.string(),
  /** Why the business canceled it itself. */
  cancel_reason: z.string().nullable().optional(),
  items: z.array(snapshotItem),
})
export type OrderSnapshot = z.infer<typeof orderSnapshot>

/** A step in an order's history, as `order_history` gives it. `byName` is absent where the reader may not see it. */
export interface HistoryRecord {
  at: string
  action: string
  byName?: string
  byOffice: boolean
  after?: OrderSnapshot
  /** The order just before this step, which may be one the reader is not shown: what the step changed is told against it. */
  before?: OrderSnapshot
  /** The invoice an invoice step is about: issued, voided, opened for revision, reissued or revised. */
  invoice?: InvoiceRef
}

/** An invoice as a history step names it, to open it. */
export interface InvoiceRef {
  id: string
  number: string
  /** Above 1 once revised under the same number. */
  revision?: number
  /** The number of the voided invoice a new one replaces. */
  replaces?: string
  reason?: string
}
const invoiceRef = z.object({ id: z.string(), number: z.string(), revision: z.number().optional(), replaces: z.string().optional(), reason: z.string().optional() })

export const historyRows = z.array(
  z.object({
    at: z.string(),
    action: z.string(),
    by_name: z.string().nullable(),
    by_office: z.boolean(),
    after: orderSnapshot.nullable().catch(null),
    before: orderSnapshot.nullable().optional().catch(null),
    invoice: invoiceRef.nullable().optional().catch(null),
  }),
)

export function historyFrom(rows: z.infer<typeof historyRows>): HistoryRecord[] {
  return rows.map(({ at, action, by_name: byName, by_office: byOffice, after, before, invoice }) => ({
    at,
    action,
    byOffice,
    ...(byName ? { byName } : {}),
    ...(after ? { after } : {}),
    ...(before ? { before } : {}),
    ...(invoice ? { invoice: { id: invoice.id, number: invoice.number, ...(invoice.revision ? { revision: invoice.revision } : {}), ...(invoice.replaces ? { replaces: invoice.replaces } : {}), ...(invoice.reason ? { reason: invoice.reason } : {}) } } : {}),
  }))
}
