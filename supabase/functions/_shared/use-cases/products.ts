/**
 * The business's products (Negocio, Productos): list them, add or change one, and bring back a
 * spreadsheet of many. Someone whose role keeps products asks; the database checks again. An AI
 * agent calls the same actions ("add sage, code P HSN, 1 LB CASE, on the traceability list",
 * "which products have no code", "import this file").
 */
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { codeTaken, importMax, planImport, type ProductBook, productInput, type ProductValues } from '../core/products.ts'
import { parsed } from './chefOrders.ts'

export interface ProductStore {
  book(): Promise<ProductBook>
  /** Adds the product, or changes it; gives its id. */
  saveProduct(product: ProductValues): Promise<string>
  /** Adds and changes these products together, all or none. */
  importProducts(products: ProductValues[]): Promise<void>
}

const importInput = z.object({ table: z.array(z.array(z.string().max(500)).max(40)).max(importMax + 1) })

export const listProducts = (store: ProductStore): Promise<ProductBook> => store.book()

/** A new product, or one changed: its code must be its own. */
export async function saveProduct(store: ProductStore, raw: unknown): Promise<{ id: string }> {
  const product = parsed(productInput, raw)
  const book = await store.book()
  if (product.id && !book.products.some((item) => item.id === product.id)) throw new RefusedError('not_allowed')
  if (codeTaken(book, product.itemCode, product.id)) throw new RefusedError('invalid', 'code_taken')
  if ('id' in product.category && !book.categories.some((category) => category.id === (product.category as { id: string }).id)) throw new RefusedError('invalid', 'unknown_category')
  return { id: await store.saveProduct(product) }
}

/**
 * A spreadsheet brought back: planned again here against the products as they are now, so the
 * screen's preview is never trusted. Nothing is saved while any row has a problem. Importing the
 * same file twice changes nothing the second time.
 */
export async function importProducts(store: ProductStore, raw: unknown): Promise<{ added: number; changed: number; same: number }> {
  const { table } = parsed(importInput, raw)
  const plan = planImport(await store.book(), table)
  if (plan.problems.length > 0 || plan.counts.error > 0) throw new RefusedError('invalid', 'import_problems')
  const saving = plan.rows.flatMap((row) => (row.kind === 'add' || row.kind === 'change') && row.values ? [row.values] : [])
  if (saving.length > 0) await store.importProducts(saving)
  return { added: plan.counts.add, changed: plan.counts.change, same: plan.counts.same }
}
