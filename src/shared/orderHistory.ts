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
  /** What a money step is about: a payment put on the invoice or taken off it, a credit memo issued or voided. */
  money?: MoneyStep
  /** The office's own step its business turned off on the order page: kept under Show all steps. */
  tucked?: boolean
}

export const reversalKinds = ['bounced', 'mistake', 'moved', 'void', 'revision', 'credit_memo'] as const
export type ReversalKind = (typeof reversalKinds)[number]

const memoLine = z.object({ description: z.string(), unit: z.string(), quantity: z.number(), reason: z.enum(['short', 'damaged', 'refused', 'price']), amountCents: z.number() })
export type MoneyMemoLine = z.infer<typeof memoLine>

/** A payment step: its share of the payment on this invoice, and (put on) what the invoice owed after it. */
export interface PaymentStep {
  payment: string
  invoice: string
  amountCents: number
  method: string
  reference?: string
  receivedOn: string
  owedAfterCents?: number
  /** Taken off: why. */
  kind?: ReversalKind
  reason?: string
}
/** A credit memo step: issued with its lines and note, or voided with why. */
export interface MemoStep {
  memo: string
  number: string
  invoice: string
  invoiceId: string
  amountCents: number
  lines?: MoneyMemoLine[]
  note?: string
  reason?: string
}
export type MoneyStep = PaymentStep | MemoStep

const paymentStep = z
  .object({
    payment: z.string(),
    invoice: z.string(),
    amount_cents: z.number(),
    method: z.string(),
    reference: z.string().optional(),
    received_on: z.string(),
    owed_after_cents: z.number().optional(),
    kind: z.enum(reversalKinds).optional(),
    reason: z.string().optional(),
  })
  .transform(({ amount_cents: amountCents, received_on: receivedOn, owed_after_cents: owedAfterCents, ...rest }): PaymentStep => ({
    ...rest,
    amountCents,
    receivedOn,
    ...(owedAfterCents === undefined ? {} : { owedAfterCents }),
  }))
const memoStep = z
  .object({
    memo: z.string(),
    number: z.string(),
    invoice: z.string(),
    invoice_id: z.string(),
    amount_cents: z.number(),
    lines: z.array(z.object({ description: z.string(), unit: z.string(), quantity: z.number(), reason: memoLine.shape.reason, amount_cents: z.number() })).optional(),
    note: z.string().optional(),
    reason: z.string().optional(),
  })
  .transform(({ invoice_id: invoiceId, amount_cents: amountCents, lines, ...rest }): MemoStep => ({
    ...rest,
    invoiceId,
    amountCents,
    ...(lines ? { lines: lines.map(({ amount_cents, ...line }) => ({ ...line, amountCents: amount_cents })) } : {}),
  }))
const moneyStep = z.union([memoStep, paymentStep])

export const isMemoStep = (step: MoneyStep): step is MemoStep => 'memo' in step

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
    money: moneyStep.nullable().optional().catch(null),
    tucked: z.boolean().optional().catch(false),
  }),
)

export function historyFrom(rows: z.infer<typeof historyRows>): HistoryRecord[] {
  return rows.map(({ at, action, by_name: byName, by_office: byOffice, after, before, invoice, money, tucked }) => ({
    at,
    action,
    byOffice,
    ...(byName ? { byName } : {}),
    ...(after ? { after } : {}),
    ...(before ? { before } : {}),
    ...(invoice ? { invoice: { id: invoice.id, number: invoice.number, ...(invoice.revision ? { revision: invoice.revision } : {}), ...(invoice.replaces ? { replaces: invoice.replaces } : {}), ...(invoice.reason ? { reason: invoice.reason } : {}) } } : {}),
    ...(money ? { money } : {}),
    ...(tucked ? { tucked } : {}),
  }))
}
