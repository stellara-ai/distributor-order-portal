/**
 * Price lists (Negocio, Precios): make and name them, set what each product costs on them (one at
 * a time or a spreadsheet at once), choose the business's default, and give a client or a
 * location its list. Someone whose role sets prices keeps the lists; whoever keeps clients gives
 * them out; the database checks again. An AI agent asks the same way ("raise apples on the
 * Hospitales list to 52", "which products have no price on it", "copy it as Hotels").
 */
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { planPrices, type PriceListDetail, type PriceListSummary, priceMax } from '../core/priceLists.ts'
import type { ProductRecord } from '../core/products.ts'
import { parsed } from './chefOrders.ts'

export interface PriceStore {
  lists(): Promise<PriceListSummary[]>
  list(id: string): Promise<PriceListDetail | undefined>
  products(): Promise<ProductRecord[]>
  /** A new list (copying another's prices when named), or one renamed; gives its id. */
  saveList(list: { id?: string; name: string; copyFrom?: string; isDefault: boolean }): Promise<string>
  /** Refused (`in_use`) while a client, a location or the default uses it. */
  removeList(id: string): Promise<void>
  /** Sets prices, or takes products off the list with none, all together. */
  setPrices(listId: string, changes: { productId: string; price: number | null }[]): Promise<void>
  /** Gives a client its list, or a location its own (none: its client's). */
  assign(target: { clientId: string } | { locationId: string }, listId: string | null): Promise<void>
}

const id = z.uuid()
const price = z.number().int().min(0).max(priceMax)
const saveInput = z.object({ id: id.optional(), name: z.string().trim().min(1).max(80), copyFrom: id.optional(), isDefault: z.boolean() })
const pricesInput = z.object({ listId: id, changes: z.array(z.object({ productId: id, price: price.nullable() })).min(1).max(5000) })
const importInput = z.object({ listId: id, table: z.array(z.array(z.string().max(500)).max(20)).max(5001) })
const assignInput = z.union([z.object({ clientId: id, listId: id }), z.object({ locationId: id, listId: id.nullable() })])

export const listPriceLists = (store: PriceStore): Promise<PriceListSummary[]> => store.lists()

export async function priceListDetail(store: PriceStore, raw: unknown): Promise<PriceListDetail> {
  const { id: listId } = parsed(z.object({ id }), raw)
  const list = await store.list(listId)
  if (!list) throw new RefusedError('not_allowed')
  return list
}

/** A new list, a copy of another, or one renamed or made the default. */
export async function savePriceList(store: PriceStore, raw: unknown): Promise<{ id: string }> {
  const list = parsed(saveInput, raw)
  if (list.id && list.copyFrom) throw new RefusedError('invalid')
  return { id: await store.saveList({ ...(list.id ? { id: list.id } : {}), name: list.name, ...(list.copyFrom ? { copyFrom: list.copyFrom } : {}), isDefault: list.isDefault }) }
}

export async function removePriceList(store: PriceStore, raw: unknown): Promise<{ id: string }> {
  const { id: listId } = parsed(z.object({ id }), raw)
  await store.removeList(listId)
  return { id: listId }
}

/** One price or many, set or taken off; each product once. A new price reaches new orders only. */
export async function setPrices(store: PriceStore, raw: unknown): Promise<{ changed: number }> {
  const { listId, changes } = parsed(pricesInput, raw)
  if (new Set(changes.map((change) => change.productId)).size !== changes.length) throw new RefusedError('invalid')
  await store.setPrices(listId, changes)
  return { changed: changes.length }
}

/** A price spreadsheet brought back, planned again here against the list as it is now. */
export async function importPrices(store: PriceStore, raw: unknown): Promise<{ set: number; removed: number; same: number }> {
  const { listId, table } = parsed(importInput, raw)
  const list = await store.list(listId)
  if (!list) throw new RefusedError('not_allowed')
  const plan = planPrices(await store.products(), list, table)
  if (plan.problems.length > 0 || plan.counts.error > 0) throw new RefusedError('invalid', 'import_problems')
  if (plan.changes.length > 0) await store.setPrices(listId, plan.changes)
  return { set: plan.counts.set, removed: plan.counts.remove, same: plan.counts.same }
}

/** A client's list (it always has one), or a location's own (none: it uses its client's). */
export async function assignPriceList(store: PriceStore, raw: unknown): Promise<{ listId: string | null }> {
  const input = parsed(assignInput, raw)
  const target = 'clientId' in input ? { clientId: input.clientId } : { locationId: input.locationId }
  await store.assign(target, input.listId)
  return { listId: input.listId }
}
