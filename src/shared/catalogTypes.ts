import type { Cents } from '@core/money'

import type { LocalizedText } from './orderTypes'

// The catalog as both the chef's screens and the office's screens read it: at one client's prices.

export interface Category {
  id: string
  name: LocalizedText
}

export interface Product {
  id: string
  name: LocalizedText
  /** How it is sold, such as "Case · 24 ct". */
  unit: LocalizedText
  /** What the business says about it, in each language (one left empty shows the other). */
  description?: LocalizedText
  categoryId: string
  /** This client's price. Null when the business has not priced it yet. */
  unitPrice: Cents | null
  /** A photo the business uploaded. Optional: the name and unit identify the product. */
  photo?: string
}

export interface Catalog {
  /** In the order the business lists them. */
  categories: Category[]
  products: Product[]
}
