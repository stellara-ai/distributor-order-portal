/**
 * Credit memos (owner, 2026-12-07): the office credits part of a delivered invoice (items short,
 * damaged or refused, or a price too high) and voids a memo issued by mistake. Someone whose role
 * keeps payments asks; the database checks again under a lock on the invoice and decides the amounts
 * from the invoice's own lines. Paid already, what the invoice no longer owes becomes the client's
 * credit. An AI agent calls the same actions ("credit LemonTree two cases of romaine, damaged, on
 * invoice 1042"). Issuing is safe to repeat: the same request id issues nothing new.
 */
import {
  type CreditableInvoice,
  type CreditLineInput,
  creditMemosInput,
  issueCreditMemoInput,
  planCreditMemo,
  voidCreditMemoInput,
} from '../core/creditMemos.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

export interface IssuedCreditMemo {
  memoId: string
  number: string
  totalCents: number
  /** What was paid on the invoice beyond what it now owes, now the client's credit. */
  returnedCents: number
}

export interface CreditMemoStore {
  /** Whether the person may keep payments. */
  mayManage(): Promise<boolean>
  /** The memo issued under this request id, if one was. */
  issuedBy(requestId: string): Promise<IssuedCreditMemo | undefined>
  /** The invoice with its lines and memos; undefined when it is not one of the business's issued invoices. */
  invoice(invoiceId: string): Promise<CreditableInvoice | undefined>
  issue(invoiceId: string, lines: CreditLineInput[], memo: string, requestId: string): Promise<IssuedCreditMemo>
  /** Voided now, or false when it was voided already. */
  void(memoId: string, reason: string): Promise<{ memoId: string; number: string; voided: boolean }>
}

async function keeper(store: CreditMemoStore) {
  if (!(await store.mayManage())) throw new RefusedError('not_allowed')
}

/** An invoice's lines, what each still has to credit, and its memos. */
export async function creditMemos(store: CreditMemoStore, input: unknown): Promise<CreditableInvoice> {
  const { invoiceId } = parsed(creditMemosInput, input)
  await keeper(store)
  const invoice = await store.invoice(invoiceId)
  if (!invoice) throw new RefusedError('not_allowed')
  return invoice
}

/** Issues a credit memo on a delivered invoice. */
export async function issueCreditMemo(store: CreditMemoStore, input: unknown): Promise<IssuedCreditMemo> {
  const asked = parsed(issueCreditMemoInput, input)
  await keeper(store)
  const earlier = await store.issuedBy(asked.requestId)
  if (earlier) return earlier
  const invoice = await store.invoice(asked.invoiceId)
  if (!invoice) throw new RefusedError('not_allowed')
  // Before delivery the invoice is corrected instead.
  if (!invoice.creditable) throw new RefusedError('closed')
  const plan = planCreditMemo(invoice.lines, asked.lines)
  if (!plan.ok) throw new RefusedError(plan.problem === 'unknown_line' ? 'stale' : 'invalid', plan.problem)
  return store.issue(asked.invoiceId, asked.lines, asked.memo ?? '', asked.requestId)
}

/** Voids a memo, with why: its invoice owes that amount again. Voided already, nothing changes. */
export async function voidCreditMemo(store: CreditMemoStore, input: unknown) {
  const { memoId, reason } = parsed(voidCreditMemoInput, input)
  await keeper(store)
  return store.void(memoId, reason)
}
