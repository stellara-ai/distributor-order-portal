import type { Thousandths } from '@core/money'

/**
 * "Same as last time" on Your usual: each product on the list at the quantity it was
 * last ordered at. A product the business no longer lists is left out, as is one
 * last ordered at zero.
 */
export function quantitiesFromLastTime(
  lastQuantities: ReadonlyMap<string, Thousandths>,
  isListed: (productId: string) => boolean,
): Record<string, Thousandths> {
  const quantities: Record<string, Thousandths> = {}
  for (const [productId, quantity] of lastQuantities) {
    if (quantity > 0 && isListed(productId)) quantities[productId] = quantity
  }
  return quantities
}

/** Whether two sets of quantities are the same products at the same quantities. */
export function sameQuantities(a: Readonly<Record<string, Thousandths>>, b: Readonly<Record<string, Thousandths>>): boolean {
  const products = Object.keys(a)
  return products.length === Object.keys(b).length && products.every((productId) => a[productId] === b[productId])
}
