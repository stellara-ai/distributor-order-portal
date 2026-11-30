import { RefusedError } from '@core/orderInput'
import { codeTaken, planImport, type ProductBook, type ProductValues } from '@core/products'

import type { Catalog } from '@/shared/catalogTypes'

/**
 * The demo's products for Negocio, Productos: the demo catalog with invented item codes, two left
 * without one as a business's older products may be. Changes stay in this tab and do not reach
 * the ordering screens. What the use cases do: codes unique whatever their case, a category named
 * made new, a spreadsheet all or nothing.
 */
export function createPrototypeProducts(catalog: Catalog) {
  const book: ProductBook = {
    categories: catalog.categories.map(({ id, name }) => ({ id, name: { ...name } })),
    products: catalog.products.map((product, at) => ({
      id: product.id,
      itemCode: at >= catalog.products.length - 2 ? null : `D ${String(at + 1).padStart(3, '0')}`,
      name: { ...product.name },
      unit: { ...product.unit },
      categoryId: product.categoryId,
      traceability: false,
      active: true,
      ...(product.photo ? { photo: { large: product.photo, thumb: product.photo } } : {}),
    })),
  }

  function put(values: ProductValues): string {
    let categoryId: string
    if ('id' in values.category) categoryId = values.category.id
    else {
      const named = values.category.name
      const found = book.categories.find((category) => [category.name.en, category.name.es].some((name) => name.toLowerCase() === named.toLowerCase()))
      categoryId = found?.id ?? crypto.randomUUID()
      if (!found) book.categories.push({ id: categoryId, name: { en: named, es: named } })
    }
    const id = values.id ?? crypto.randomUUID()
    const at = book.products.findIndex((item) => item.id === id)
    const kept = book.products[at]?.photo
    const product = { id, itemCode: values.itemCode, name: { ...values.name }, unit: { ...values.unit }, categoryId, traceability: values.traceability, active: values.active, ...(kept ? { photo: kept } : {}) }
    if (at === -1) book.products.push(product)
    else book.products[at] = product
    return id
  }

  return {
    book: () => book,
    save(values: ProductValues): string {
      if (values.id && !book.products.some((item) => item.id === values.id)) throw new RefusedError('not_allowed')
      if (codeTaken(book, values.itemCode, values.id)) throw new RefusedError('invalid', 'code_taken')
      return put(values)
    },
    /** A photo made in this tab is shown from an address of its own, as the server's would be. */
    setPhoto(productId: string, photo: { large: Blob; thumb: Blob } | null) {
      const product = book.products.find((item) => item.id === productId)
      if (!product) throw new RefusedError('not_allowed')
      if (photo) product.photo = { large: URL.createObjectURL(photo.large), thumb: URL.createObjectURL(photo.thumb) }
      else delete product.photo
    },
    importTable(table: string[][]) {
      const plan = planImport(book, table)
      if (plan.problems.length > 0 || plan.counts.error > 0) throw new RefusedError('invalid', 'import_problems')
      for (const row of plan.rows) if (row.values && (row.kind === 'add' || row.kind === 'change')) put(row.values)
      return { added: plan.counts.add, changed: plan.counts.change, same: plan.counts.same }
    },
  }
}
