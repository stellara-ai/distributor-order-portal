/**
 * Credit memos (owner, 2026-12-07): part of a delivered invoice credited back, line by line, without
 * changing the invoice. Items short, damaged or refused are credited at the price invoiced; a price
 * charged too high is credited by the difference. No line is credited beyond what it was invoiced, in
 * quantity or in money, counting memos issued before. Pure rules shared by the screen (its preview)
 * and the server (which checks again under a lock).
 */
import * as z from 'zod'

import { type Cents, lineAmount, sumCents, type Thousandths } from './money.ts'

export const creditReasons = ['short', 'damaged', 'refused', 'price'] as const
export type CreditReason = (typeof creditReasons)[number]

/** An invoice line as a memo sees it: what was invoiced, and what memos issued before took off. */
export interface CreditableLine {
  itemId: string
  /** The order line it bills: its product, else the order's own line (a request). */
  lineOf?: string
  description: string
  unit: string
  quantity: Thousandths
  unitPriceCents: Cents
  amountCents: Cents
  /** Quantity credited as short, damaged or refused. */
  creditedQuantity: Thousandths
  /** Money credited, for any reason. */
  creditedCents: Cents
}

export interface CreditMemoLine {
  itemId: string
  lineOf?: string
  description: string
  unit: string
  quantity: Thousandths
  reason: CreditReason
  amountCents: Cents
}

export interface CreditMemo {
  id: string
  number: string
  invoiceId: string
  issuedAt: string
  totalCents: Cents
  status: 'issued' | 'void'
  memo?: string
  voidReason?: string
  voidedAt?: string
  lines: CreditMemoLine[]
}

/** An invoice and its memos, for the office. */
export interface CreditableInvoice {
  invoiceId: string
  number: string
  /** Memos are issued only on an issued invoice whose order was delivered. */
  creditable: boolean
  lines: CreditableLine[]
  memos: CreditMemo[]
}

const requestId = z.uuid()
export const creditLineInput = z.object({
  itemId: z.uuid(),
  quantity: z.number().int().positive().max(2_000_000_000),
  reason: z.enum(creditReasons),
  /** For a price, the unit price it should have been. */
  priceCents: z.number().int().min(0).max(2_000_000_000).optional(),
})
export type CreditLineInput = z.infer<typeof creditLineInput>

export const issueCreditMemoInput = z.object({
  invoiceId: z.uuid(),
  lines: z.array(creditLineInput).min(1).max(500),
  memo: z.string().trim().max(500).optional(),
  requestId,
})
export type IssueCreditMemoInput = z.infer<typeof issueCreditMemoInput>

export const voidCreditMemoInput = z.object({ memoId: z.uuid(), reason: z.string().trim().min(1).max(280) })
export const creditMemosInput = z.object({ invoiceId: z.uuid() })

/** What a line still has to credit. */
export function creditLeft(line: CreditableLine): { quantity: Thousandths; cents: Cents } {
  return { quantity: Math.max(line.quantity - line.creditedQuantity, 0), cents: Math.max(line.amountCents - line.creditedCents, 0) }
}

/** Why a memo cannot be issued as asked. */
export type CreditProblem = 'unknown_line' | 'twice' | 'too_many' | 'price_missing' | 'price_not_lower' | 'nothing' | 'too_much'

export type CreditPlan =
  | { ok: true; totalCents: Cents; lines: { itemId: string; cents: Cents }[] }
  | { ok: false; problem: CreditProblem; itemId?: string }

/** One line's credit: the price invoiced for what was not kept, or the difference for a price. */
export function lineCredit(line: Pick<CreditableLine, 'unitPriceCents'>, asked: Pick<CreditLineInput, 'quantity' | 'reason' | 'priceCents'>): Cents {
  const perUnit = asked.reason === 'price' ? line.unitPriceCents - (asked.priceCents ?? line.unitPriceCents) : line.unitPriceCents
  return perUnit > 0 ? lineAmount(perUnit, asked.quantity) : 0
}

/** Checks the lines asked against the invoice, as the server does, and gives each line's credit. */
export function planCreditMemo(lines: readonly CreditableLine[], asked: readonly CreditLineInput[]): CreditPlan {
  if (asked.length === 0) return { ok: false, problem: 'nothing' }
  const seen = new Set<string>()
  const planned: { itemId: string; cents: Cents }[] = []
  for (const item of asked) {
    const line = lines.find((candidate) => candidate.itemId === item.itemId)
    if (!line) return { ok: false, problem: 'unknown_line', itemId: item.itemId }
    if (seen.has(item.itemId)) return { ok: false, problem: 'twice', itemId: item.itemId }
    seen.add(item.itemId)
    const left = creditLeft(line)
    if (item.quantity <= 0 || item.quantity > left.quantity) return { ok: false, problem: 'too_many', itemId: item.itemId }
    if (item.reason === 'price') {
      if (item.priceCents === undefined) return { ok: false, problem: 'price_missing', itemId: item.itemId }
      if (item.priceCents >= line.unitPriceCents) return { ok: false, problem: 'price_not_lower', itemId: item.itemId }
    }
    const cents = lineCredit(line, item)
    if (cents <= 0) return { ok: false, problem: 'nothing', itemId: item.itemId }
    if (cents > left.cents) return { ok: false, problem: 'too_much', itemId: item.itemId }
    planned.push({ itemId: item.itemId, cents })
  }
  return { ok: true, totalCents: sumCents(planned.map((line) => line.cents)), lines: planned }
}

/** The memos still in force on an invoice, in all. */
export function creditedOn(memos: readonly CreditMemo[]): Cents {
  return sumCents(memos.filter((memo) => memo.status === 'issued').map((memo) => memo.totalCents))
}
