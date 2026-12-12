import { deliveryPeriods } from './delivery.ts'
import { removalReasons } from './orderChanges.ts'
import { orderStatuses } from './orderStatus.ts'
import * as z from 'zod'

import type { InvoiceFile, OfficeRequest, PastOrder, PastOrderLine, SignedRecord } from './order.ts'
import { lineProblemKinds, outcomes } from './signing.ts'

/** The columns an order is read from, with its lines. Row-level security decides which orders. */
export const orderColumns =
  'reference, location_id, status, placed_by_name, placed_by_email, placed_by_phone, sent_at, delivery_date, moved_from, moved_at, delivery_time, note, revision, chef_change, cancel_request, correcting, order_office_reasons (cancel_reason, correcting_reason), invoice_voided, confirmed_at, undo_until, delivered_at, scheduled_sends (favorite_name, set_by_name), ' +
  'order_items (id, position, product_id, name_en, name_es, unit_en, unit_es, quantity, unit_price_cents, original_quantity, removal_reason, changed_at, added_at, substitutes)'

/** What was signed, for the screens that show it. */
export const signedColumns =
  'invoices (number, status, imported, pdf_path), deliveries (outcome, signer_name, signed_at, signature_path, signed_pdf_path, by_client, reason, comment, delivery_items!delivery_items_delivery_id_invoice_id_fkey (problem, delivered_quantity, reason, invoice_items (description, quantity)))'

const itemRow = z.object({
  id: z.string(),
  position: z.number(),
  product_id: z.string().nullable(),
  name_en: z.string(),
  name_es: z.string(),
  unit_en: z.string(),
  unit_es: z.string(),
  quantity: z.number(),
  unit_price_cents: z.number().nullable(),
  original_quantity: z.number().nullable(),
  removal_reason: z.enum(removalReasons).nullable(),
  changed_at: z.string().nullable(),
  added_at: z.string().nullable(),
  substitutes: z.string().nullable(),
})
type ItemRow = z.infer<typeof itemRow>

const text = z.object({ en: z.string(), es: z.string() })
const change = z.object({ originalQuantity: z.number(), reason: z.enum(removalReasons).optional(), changedAt: z.string() })
const added = z.object({ at: z.string(), substitutes: z.string().optional() })
const deliveryTime = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('period'), period: z.enum(deliveryPeriods), from: z.string(), to: z.string() }),
  z.object({ kind: z.literal('exact'), at: z.string() }),
])
/** Kept whole on the order when a chef changes it, in the app's own shape. */
const chefChange = z.object({
  at: z.string(),
  by: z.string(),
  before: z.object({
    deliveryDate: z.string(),
    moved: z.object({ from: z.string(), at: z.string() }).optional(),
    deliveryTime: deliveryTime.optional(),
    note: z.string(),
    lines: z.array(
      z.object({
        productId: z.string(),
        name: text,
        unit: text,
        unitPrice: z.number().nullable(),
        quantity: z.number(),
        change: change.optional(),
        added: added.optional(),
      }),
    ),
    requests: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        quantity: z.number(),
        unitPrice: z.number().nullable().optional(),
        change: change.optional(),
        added: added.optional(),
      }),
    ),
  }),
})

export const orderRow = z.object({
  reference: z.string(),
  location_id: z.string(),
  status: z.enum(orderStatuses),
  placed_by_name: z.string(),
  placed_by_email: z.string(),
  placed_by_phone: z.string().nullable(),
  sent_at: z.string(),
  delivery_date: z.string(),
  moved_from: z.string().nullable(),
  moved_at: z.string().nullable(),
  delivery_time: deliveryTime.nullable(),
  note: z.string(),
  revision: z.number(),
  chef_change: chefChange.nullable(),
  cancel_request: z.object({ at: z.string(), by: z.string(), keptAt: z.string().optional() }).nullable(),
  /** The office's reasons (owner, 2026-12-12): its staff read them, a customer reads none. */
  order_office_reasons: z.object({ cancel_reason: z.string().nullable(), correcting_reason: z.string().nullable() }).nullable().optional().catch(null),
  correcting: z
    .object({ invoice_id: z.string(), number: z.string(), method: z.enum(['void_and_replace', 'revise']) })
    .nullable()
    .catch(null),
  invoice_voided: z.boolean().catch(false),
  confirmed_at: z.string().nullable(),
  undo_until: z.string().nullable(),
  delivered_at: z.string().nullable(),
  // Readable by the location's people and the office; anyone else sees none.
  scheduled_sends: z.object({ favorite_name: z.string(), set_by_name: z.string() }).nullable().optional().catch(null),
  order_items: z.array(itemRow),
  invoices: z.array(z.object({ number: z.string(), status: z.string(), imported: z.boolean(), pdf_path: z.string().nullable() })).optional(),
  deliveries: z
    .array(
      z.object({
        outcome: z.enum(outcomes),
        signer_name: z.string().nullable(),
        signed_at: z.string(),
        signature_path: z.string().nullable(),
        signed_pdf_path: z.string().nullable(),
        by_client: z.boolean(),
        reason: z.string().nullable().optional(),
        comment: z.string().nullable().optional(),
        delivery_items: z.array(z.object({ problem: z.enum(lineProblemKinds), delivered_quantity: z.number(), reason: z.string(), invoice_items: z.object({ description: z.string(), quantity: z.number() }) })),
      }),
    )
    .optional(),
})

/** Its invoice was issued here, so it can be signed. */
export function isIssuedHere({ invoices }: Pick<z.infer<typeof orderRow>, 'invoices'>): boolean {
  return invoices?.some(({ status, imported }) => status === 'issued' && !imported) ?? false
}

/** The PDF to open: signed, the copy with the latest signature; otherwise as issued. */
export function latestCopy(issued: string | null, deliveries: readonly { signed_at: string; signed_pdf_path: string | null }[]): string | null {
  return [...deliveries].sort((a, b) => b.signed_at.localeCompare(a.signed_at)).find((copy) => copy.signed_pdf_path)?.signed_pdf_path ?? issued
}

/** Nothing for an order without an invoice made here, or whose invoices were not read. */
function invoiceFrom({ status, invoices, deliveries }: z.infer<typeof orderRow>): 'coming' | InvoiceFile | undefined {
  if (!invoices) return undefined
  const issued = invoices.find((invoice) => invoice.status === 'issued')
  if (issued?.imported) return undefined
  const path = issued && latestCopy(issued.pdf_path, deliveries ?? [])
  if (issued && path) return { number: issued.number, path }
  return issued || status === 'confirmed' ? 'coming' : undefined
}

function signedFrom(deliveries: NonNullable<z.infer<typeof orderRow>['deliveries']>): SignedRecord[] {
  return [...deliveries]
    .sort((a, b) => a.signed_at.localeCompare(b.signed_at))
    .map((row) => ({
      outcome: row.outcome,
      ...(row.signer_name ? { signerName: row.signer_name } : {}),
      signedAt: row.signed_at,
      ...(row.signature_path ? { signaturePath: row.signature_path } : {}),
      byClient: row.by_client,
      ...(row.reason ? { reason: row.reason } : {}),
      ...(row.comment ? { comment: row.comment } : {}),
      problems: row.delivery_items.map((item) => ({
        description: item.invoice_items.description,
        problem: item.problem,
        delivered: item.delivered_quantity,
        invoiced: item.invoice_items.quantity,
        reason: item.reason,
      })),
    }))
}

/** What the office did to a line. A line replaced is named by its product, or by its own id when it is a request. */
function officeMarks(item: ItemRow, idOfRow: ReadonlyMap<string, string>): Pick<PastOrderLine, 'change' | 'added'> {
  const replaced = item.substitutes === null ? undefined : idOfRow.get(item.substitutes)
  return {
    ...(item.original_quantity !== null && item.changed_at !== null
      ? { change: { originalQuantity: item.original_quantity, ...(item.removal_reason ? { reason: item.removal_reason } : {}), changedAt: item.changed_at } }
      : {}),
    ...(item.added_at !== null ? { added: { at: item.added_at, ...(replaced ? { substitutes: replaced } : {}) } } : {}),
  }
}

/** An order as every screen reads it. A line without a product is a request. */
export function orderFrom(row: z.infer<typeof orderRow>): PastOrder {
  const items = [...row.order_items].sort((a, b) => a.position - b.position)
  const idOfRow = new Map(items.map((item) => [item.id, item.product_id ?? item.id]))
  const lines: PastOrderLine[] = []
  const requests: OfficeRequest[] = []
  for (const item of items) {
    const marks = officeMarks(item, idOfRow)
    if (item.product_id === null) {
      requests.push({ id: item.id, text: item.name_en, quantity: item.quantity, unitPrice: item.unit_price_cents, ...marks })
    } else {
      lines.push({
        productId: item.product_id,
        name: { en: item.name_en, es: item.name_es },
        unit: { en: item.unit_en, es: item.unit_es },
        unitPrice: item.unit_price_cents,
        quantity: item.quantity,
        ...marks,
      })
    }
  }
  const invoice = invoiceFrom(row)
  return {
    reference: row.reference,
    locationId: row.location_id,
    placedBy: { name: row.placed_by_name, email: row.placed_by_email, ...(row.placed_by_phone ? { phone: row.placed_by_phone } : {}) },
    sentAt: row.sent_at,
    deliveryDate: row.delivery_date,
    ...(row.moved_from !== null && row.moved_at !== null ? { moved: { from: row.moved_from, at: row.moved_at } } : {}),
    ...(row.delivery_time ? { deliveryTime: row.delivery_time } : {}),
    status: row.status,
    revision: row.revision,
    ...(row.chef_change ? { chefChange: row.chef_change } : {}),
    ...(row.cancel_request ? { cancelRequest: row.cancel_request } : {}),
    ...(row.order_office_reasons?.cancel_reason ? { cancelReason: row.order_office_reasons.cancel_reason } : {}),
    ...(row.invoice_voided ? { invoiceVoided: true } : {}),
    ...(row.correcting ? { correcting: { invoiceId: row.correcting.invoice_id, number: row.correcting.number, method: row.correcting.method, reason: row.order_office_reasons?.correcting_reason ?? '' } } : {}),
    ...(row.confirmed_at ? { confirmedAt: row.confirmed_at } : {}),
    ...(row.confirmed_at && row.undo_until ? { undoUntil: row.undo_until } : {}),
    ...(row.delivered_at ? { deliveredAt: row.delivered_at } : {}),
    ...(row.scheduled_sends ? { scheduled: { favorite: row.scheduled_sends.favorite_name, setBy: row.scheduled_sends.set_by_name } } : {}),
    lines,
    requests,
    note: row.note,
    ...(row.deliveries && row.deliveries.length > 0 ? { signed: signedFrom(row.deliveries) } : {}),
    ...(invoice ? { invoice } : {}),
  }
}
