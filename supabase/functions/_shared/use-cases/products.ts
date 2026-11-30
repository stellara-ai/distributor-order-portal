/**
 * The business's products (Negocio, Productos): list them, add or change one, and bring back a
 * spreadsheet of many. Someone whose role keeps products asks; the database checks again. An AI
 * agent calls the same actions ("add sage, code P HSN, 1 LB CASE, on the traceability list",
 * "which products have no code", "import this file").
 */
import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { codeTaken, importMax, photoMaxBytes, type PhotoType, photoType, planImport, type ProductBook, productInput, type ProductValues } from '../core/products.ts'
import { parsed } from './chefOrders.ts'

export interface ProductStore {
  book(): Promise<ProductBook>
  /** Adds the product, or changes it; gives its id. */
  saveProduct(product: ProductValues): Promise<string>
  /** Adds and changes these products together, all or none. */
  importProducts(products: ProductValues[]): Promise<void>
  /** Keeps a photo file under the business's folder; gives its path. */
  keepPhoto(productId: string, size: 'large' | 'thumb', bytes: Uint8Array, type: PhotoType): Promise<string>
  /** Records the product's photo, or takes it off with none; gives the files it replaced. */
  setPhoto(productId: string, photo: { large: string; thumb: string } | null): Promise<string[]>
  /** Removes kept photo files no product uses any more. */
  removePhotos(paths: string[]): Promise<void>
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

const base64 = z.string().min(1).max(600_000)
const photoInput = z.union([
  z.object({ productId: z.uuid(), large: base64, thumb: base64 }),
  z.object({ productId: z.uuid(), remove: z.literal(true) }),
])

/** A photo file sent as base64: a WebP or JPEG no heavier than its size allows. */
function photoFile(data: string, size: 'large' | 'thumb'): { bytes: Uint8Array; type: PhotoType } {
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0))
  } catch {
    throw new RefusedError('invalid', 'not_a_photo')
  }
  const type = photoType(bytes)
  if (!type) throw new RefusedError('invalid', 'not_a_photo')
  if (bytes.byteLength > photoMaxBytes[size]) throw new RefusedError('invalid', 'too_large')
  return { bytes, type }
}

/**
 * Sets a product's photo in its two sizes, as the screen made them from what was uploaded (or,
 * later, from a generated photo), or takes it off. The files it replaces are removed after.
 */
export async function setProductPhoto(store: ProductStore, raw: unknown): Promise<{ productId: string; photo: { large: string; thumb: string } | null }> {
  const input = parsed(photoInput, raw)
  if ('remove' in input) {
    await store.removePhotos(await store.setPhoto(input.productId, null))
    return { productId: input.productId, photo: null }
  }
  const large = photoFile(input.large, 'large')
  const thumb = photoFile(input.thumb, 'thumb')
  const photo = {
    large: await store.keepPhoto(input.productId, 'large', large.bytes, large.type),
    thumb: await store.keepPhoto(input.productId, 'thumb', thumb.bytes, thumb.type),
  }
  let replaced: string[]
  try {
    replaced = await store.setPhoto(input.productId, photo)
  } catch (failure) {
    // Not recorded: the files just kept would belong to nothing.
    await store.removePhotos([photo.large, photo.thumb])
    throw failure
  }
  await store.removePhotos(replaced)
  return { productId: input.productId, photo }
}
