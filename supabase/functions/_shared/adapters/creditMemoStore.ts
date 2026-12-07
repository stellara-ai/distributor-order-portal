/**
 * Credit memos in Supabase. Read with the person's own rights (the office reads, through row-level
 * security); issued and voided with the server's key, always for that person, whose permission the
 * database checks again.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import * as z from 'zod'

import { type CreditMemo, creditReasons, type CreditableLine } from '../core/creditMemos.ts'
import { lineAmount } from '../core/money.ts'
import { RefusedError } from '../core/orderInput.ts'
import type { CreditMemoStore } from '../use-cases/creditMemos.ts'
import { rowsOf, savedBy } from './orderTables.ts'

const officeRows = z.array(z.object({ business_id: z.string() }))
const invoiceRow = z.object({ id: z.string(), number: z.string(), status: z.string(), order_id: z.string().nullable() }).nullable()
const itemRows = z.array(
  z.object({
    id: z.string(),
    product_id: z.string().nullable(),
    order_item_id: z.string().nullable(),
    description: z.string(),
    unit: z.string(),
    quantity: z.number(),
    unit_price_cents: z.number(),
    amount_cents: z.number(),
  }),
)
const memoRows = z.array(
  z.object({
    id: z.string(),
    number: z.string(),
    invoice_id: z.string(),
    created_at: z.string(),
    total_cents: z.number(),
    status: z.enum(['draft', 'issued', 'void']),
    memo: z.string(),
    void_reason: z.string().nullable(),
    voided_at: z.string().nullable(),
    credit_memo_items: z.array(z.object({ invoice_item_id: z.string(), quantity: z.number(), unit_price_cents: z.number(), reason: z.enum(creditReasons) })),
  }),
)
const issuedAnswer = z.object({ memo: z.string(), number: z.string(), total_cents: z.number(), returned_cents: z.number() })
const voidAnswer = z.object({ memo: z.string(), number: z.string(), voided: z.boolean() })

export function createCreditMemoStore({ asPerson, asServer, userId, via }: { asPerson: SupabaseClient; asServer: SupabaseClient; userId: string; via: string }): CreditMemoStore {
  /** The person's first office, as the screens open it. */
  async function office() {
    const result = await asPerson.from('memberships').select('business_id').eq('user_id', userId).is('client_id', null).is('removed_at', null).order('created_at').limit(1)
    const [place] = rowsOf('the office', officeRows, result)
    if (!place) throw new RefusedError('not_allowed')
    return place.business_id
  }
  const person = async () => ({ p_user: userId, p_via: via, p_business: await office() })

  return {
    async mayManage() {
      return rowsOf('the permission', z.boolean(), await asPerson.rpc('may_manage_payments', { p_business: await office() }))
    },
    async issuedBy(requestId) {
      const businessId = await office()
      const row = rowsOf(
        'the credit memo',
        z.object({ id: z.string(), number: z.string(), total_cents: z.number() }).nullable(),
        await asPerson.from('credit_memos').select('id, number, total_cents').eq('business_id', businessId).eq('request_id', requestId).maybeSingle(),
      )
      return row ? { memoId: row.id, number: row.number, totalCents: row.total_cents, returnedCents: 0 } : undefined
    },
    async invoice(invoiceId) {
      const businessId = await office()
      const invoice = rowsOf('the invoice', invoiceRow, await asPerson.from('invoices').select('id, number, status, order_id').eq('id', invoiceId).eq('business_id', businessId).maybeSingle())
      if (!invoice || invoice.status !== 'issued') return undefined
      const [order, items, memos] = await Promise.all([
        invoice.order_id
          ? asPerson.from('orders').select('status').eq('id', invoice.order_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        asPerson.from('invoice_items').select('id, product_id, order_item_id, description, unit, quantity, unit_price_cents, amount_cents').eq('invoice_id', invoiceId).order('position'),
        asPerson
          .from('credit_memos')
          .select('id, number, invoice_id, created_at, total_cents, status, memo, void_reason, voided_at, credit_memo_items (invoice_item_id, quantity, unit_price_cents, reason)')
          .eq('invoice_id', invoiceId)
          .order('created_at', { ascending: false }),
      ])
      const status = rowsOf('the order', z.object({ status: z.string() }).nullable(), order)?.status
      const itemList = rowsOf('the invoice lines', itemRows, items)
      const memoList = rowsOf('the credit memos', memoRows, memos).filter((memo) => memo.status !== 'draft')
      const named = new Map(itemList.map((item) => [item.id, item]))
      const lineOf = (itemId: string) => {
        const item = named.get(itemId)
        const id = item?.product_id ?? item?.order_item_id
        return id ? { lineOf: id } : {}
      }

      const lines: CreditableLine[] = itemList.map((item) => {
        const credited = memoList.filter((memo) => memo.status === 'issued').flatMap((memo) => memo.credit_memo_items.filter((line) => line.invoice_item_id === item.id))
        return {
          itemId: item.id,
          ...lineOf(item.id),
          description: item.description,
          unit: item.unit,
          quantity: item.quantity,
          unitPriceCents: item.unit_price_cents,
          amountCents: item.amount_cents,
          creditedQuantity: credited.filter((line) => line.reason !== 'price').reduce((sum, line) => sum + line.quantity, 0),
          creditedCents: credited.reduce((sum, line) => sum + lineAmount(line.unit_price_cents, line.quantity), 0),
        }
      })
      const memoOf = (memo: (typeof memoList)[number]): CreditMemo => ({
        id: memo.id,
        number: memo.number,
        invoiceId: memo.invoice_id,
        issuedAt: memo.created_at,
        totalCents: memo.total_cents,
        status: memo.status === 'void' ? 'void' : 'issued',
        ...(memo.memo ? { memo: memo.memo } : {}),
        ...(memo.void_reason ? { voidReason: memo.void_reason } : {}),
        ...(memo.voided_at ? { voidedAt: memo.voided_at } : {}),
        lines: memo.credit_memo_items.map((line) => ({
          itemId: line.invoice_item_id,
          ...lineOf(line.invoice_item_id),
          description: named.get(line.invoice_item_id)?.description ?? '',
          unit: named.get(line.invoice_item_id)?.unit ?? '',
          quantity: line.quantity,
          reason: line.reason,
          amountCents: lineAmount(line.unit_price_cents, line.quantity),
        })),
      })
      return { invoiceId: invoice.id, number: invoice.number, creditable: status === 'delivered', lines, memos: memoList.map(memoOf) }
    },
    async issue(invoiceId, lines, memo, requestId) {
      const answer = savedBy(
        'Issuing the credit memo',
        await asServer.rpc('issue_credit_memo', {
          ...(await person()),
          p_invoice: invoiceId,
          p_lines: lines.map((line) => ({ item: line.itemId, quantity: line.quantity, reason: line.reason, ...(line.reason === 'price' ? { price: line.priceCents } : {}) })),
          p_memo: memo,
          p_request: requestId,
        }),
      )
      const issued = issuedAnswer.parse(answer)
      return { memoId: issued.memo, number: issued.number, totalCents: issued.total_cents, returnedCents: issued.returned_cents }
    },
    async void(memoId, reason) {
      const answer = voidAnswer.parse(savedBy('Voiding the credit memo', await asServer.rpc('void_credit_memo', { ...(await person()), p_memo: memoId, p_reason: reason })))
      return { memoId: answer.memo, number: answer.number, voided: answer.voided }
    },
  }
}
