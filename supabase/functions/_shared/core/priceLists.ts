/**
 * Price lists (Negocio, Precios): what each product costs a client. A business has one or more
 * lists; each client has one, and a location may have its own; one list is the business's
 * default, which a new client starts with, so no client is ever left without prices. A price
 * change reaches new orders only: an order keeps the price each line was ordered at.
 *
 * A list goes out as a spreadsheet and comes back the same way as the products do: the plan the
 * office previews is the plan the server runs. Pure, no I/O.
 */
import { type Cents, parseMoney } from './money.ts'
import { codeKey, type ProductRecord } from './products.ts'

export interface PriceListSummary {
  id: string
  name: string
  /** New clients start with it. */
  isDefault: boolean
  /** How many products it prices. */
  priced: number
  /** The clients and locations that order at it. */
  clients: { id: string; name: string }[]
  locations: { id: string; name: string; clientName: string }[]
}

export interface PriceListDetail {
  id: string
  name: string
  isDefault: boolean
  /** Each priced product's price, by product id. A product not here is not on the list. */
  prices: Record<string, Cents>
}

/** The most a price may be: far above any case of anything. */
export const priceMax: Cents = 10_000_000

/**
 * A price as the office types it, in either language's way of writing numbers: "12.5", "12,5"
 * (a decimal comma), "1,234.00", "1.234,00", "$9". Of a dot and a comma, the last is the decimal
 * mark; a lone comma is one when one or two digits follow it. Undefined when it is not a price.
 */
export function readPrice(text: string): Cents | undefined {
  let plain = text.replace(/^\s*\$/, '').replace(/\s/g, '')
  const dot = plain.lastIndexOf('.')
  const comma = plain.lastIndexOf(',')
  if (comma > dot && (dot !== -1 || /,\d{1,2}$/.test(plain))) plain = plain.replaceAll('.', '').replace(/,(?=\d*$)/, '.')
  try {
    const cents = parseMoney(plain)
    return cents >= 0 && cents <= priceMax ? cents : undefined
  } catch {
    return undefined
  }
}

/** A price written for a spreadsheet: plain, two decimals, no currency sign. */
export const writePrice = (cents: Cents): string => (cents / 100).toFixed(2)

/** The columns, in the order they are written. A file brought back needs `price` and `product_id` or `item_code`. */
export const priceColumns = ['item_code', 'name_en', 'unit_en', 'price', 'product_id'] as const
type PriceColumn = (typeof priceColumns)[number]

/** Every active product with its price on the list, or an empty price where it is not on it. */
export function priceTable(products: readonly ProductRecord[], list: PriceListDetail): string[][] {
  const sorted = products.filter((product) => product.active || list.prices[product.id] !== undefined).sort((one, other) => one.name.en.localeCompare(other.name.en))
  return [
    [...priceColumns],
    ...sorted.map((product) => {
      const price = list.prices[product.id]
      return [product.itemCode ?? '', product.name.en, product.unit.en, price === undefined ? '' : writePrice(price), product.id]
    }),
  ]
}

export type PriceProblem = 'no_rows' | 'too_many_rows' | 'missing_column' | 'unknown_product' | 'bad_price' | 'product_repeated'

export interface PriceRow {
  /** Its line in the file, the header being line 1. */
  line: number
  /** set: a new or changed price; remove: emptied, so off the list; same: as it is. */
  kind: 'set' | 'remove' | 'same' | 'error'
  problems: PriceProblem[]
  /** What it names, to say which row is which. */
  label: string
  productId?: string
  price?: Cents
}

export interface PricePlan {
  problems: PriceProblem[]
  rows: PriceRow[]
  /** What saving changes: a price, or null to take the product off the list. */
  changes: { productId: string; price: Cents | null }[]
  counts: Record<PriceRow['kind'], number>
}

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/[\s-]+/g, '_')

/**
 * What bringing back a price spreadsheet would do. A row finds its product by the id the export
 * wrote, else by its item code. A price emptied takes the product off the list; a product left out
 * of the file keeps its price. Nothing is saved while any row has a problem.
 */
export function planPrices(products: readonly ProductRecord[], list: PriceListDetail, table: readonly (readonly string[])[]): PricePlan {
  const counts = { set: 0, remove: 0, same: 0, error: 0 }
  const empty = (problem: PriceProblem): PricePlan => ({ problems: [problem], rows: [], changes: [], counts })
  const [header, ...body] = table
  if (!header || body.length === 0) return empty('no_rows')
  if (body.length > 5000) return empty('too_many_rows')
  const at = new Map<PriceColumn, number>()
  header.forEach((name, index) => {
    const column = priceColumns.find((known) => known === fold(name))
    if (column && !at.has(column)) at.set(column, index)
  })
  if (!at.has('price') || (!at.has('product_id') && !at.has('item_code'))) return empty('missing_column')

  const byId = new Map(products.map((product) => [product.id, product]))
  const byCode = new Map(products.flatMap((product) => (product.itemCode === null ? [] : [[codeKey(product.itemCode), product] as const])))
  const seen = new Set<string>()
  const rows = body.map((cells, index): PriceRow => {
    const cell = (column: PriceColumn) => {
      const position = at.get(column)
      return position === undefined ? '' : (cells[position] ?? '').trim()
    }
    const line = index + 2
    const id = cell('product_id')
    const code = cell('item_code')
    const product = id ? byId.get(id) : code ? byCode.get(codeKey(code)) : undefined
    const label = product?.name.en ?? (cell('name_en') || code || id)
    if (!product) return { line, kind: 'error', problems: ['unknown_product'], label }
    const problems: PriceProblem[] = []
    if (seen.has(product.id)) problems.push('product_repeated')
    seen.add(product.id)
    const given = cell('price')
    const price = given ? readPrice(given) : undefined
    if (given && price === undefined) problems.push('bad_price')
    if (problems.length > 0) return { line, kind: 'error', problems, label, productId: product.id }
    const now = list.prices[product.id]
    if (price === undefined) return { line, kind: now === undefined ? 'same' : 'remove', problems, label, productId: product.id }
    return { line, kind: now === price ? 'same' : 'set', problems, label, productId: product.id, price }
  })
  for (const row of rows) counts[row.kind]++
  const changes = rows.flatMap((row) => (row.productId && (row.kind === 'set' || row.kind === 'remove') ? [{ productId: row.productId, price: row.kind === 'set' ? (row.price ?? null) : null }] : []))
  return { problems: [], rows, changes, counts }
}
