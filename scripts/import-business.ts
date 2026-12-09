/**
 * Brings a business's own records into the linked Supabase project: its clients' locations,
 * products and prices, product photos, and past invoices with the orders behind them.
 * Holds no data itself: everything is read from a folder that is never committed.
 *
 *   node --experimental-transform-types scripts/import-business.ts inputs --check     says what it would do
 *   node --experimental-transform-types scripts/import-business.ts inputs --apply     does it; safe to run again
 *
 * Nothing is guessed. A product whose code, unit or Spanish name is missing or unclear comes
 * in with a note for the office to review. Prices come from the catalog file. Each product's pack
 * is read from its name and unit as the app's import reads it: a proposal the office checks (its
 * Products list, "Pack to check"), the unit written from it, and the catalog's name kept where the
 * pack was taken out of it. Past orders keep the unit their invoice said.
 */

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { lineAmount, parseMoney, parseQuantity, sumCents } from '../supabase/functions/_shared/core/money.ts'
import { hasPack, packUnit, readPack } from '../supabase/functions/_shared/core/packs.ts'

interface BusinessFile {
  name: string
  address: string[]
  email: string
  phone: string
  client: string
  priceList: string
  locations: { key: string; name: string; billTo: string[]; address: string[] }[]
  /** The category as the catalog names it, and its English and Spanish names. */
  categories: [string, string, string][]
  files: { catalog: string; lines: string; photos: string }
}

type Row = Record<string, string>

/** Reads a comma-separated file whose fields may be quoted. */
function readCsv(path: string): Row[] {
  const records: string[][] = [[]]
  let field = ''
  let quoted = false
  const text = readFileSync(path, 'utf8').replace(/^﻿/, '')
  const endField = () => {
    records.at(-1)?.push(field)
    field = ''
  }
  for (let at = 0; at < text.length; at++) {
    const char = text[at] ?? ''
    if (quoted) {
      if (char !== '"') field += char
      else if (text[at + 1] === '"') field += text[++at] ?? ''
      else quoted = false
    } else if (char === '"') quoted = true
    else if (char === ',') endField()
    else if (char === '\n') {
      endField()
      records.push([])
    } else if (char !== '\r') field += char
  }
  if (field !== '' || (records.at(-1)?.length ?? 0) > 0) endField()
  const [header = [], ...rows] = records.filter((record) => record.length > 0 && !(record.length === 1 && record[0] === ''))
  return rows.map((values, index) => {
    if (values.length !== header.length) throw new Error(`${path}, row ${index + 2}: ${values.length} fields, not ${header.length}.`)
    return Object.fromEntries(header.map((name, column) => [name, (values[column] ?? '').trim()]))
  })
}

const [root, mode] = process.argv.slice(2)
if (!root || !['--check', '--apply'].includes(mode ?? '')) throw new Error('Usage: import-business.ts <folder> --check | --apply')

const business = JSON.parse(readFileSync(join(root, 'import/business.json'), 'utf8')) as BusinessFile

/** The same record has the same id on every run, so running again adds nothing twice. */
function idOf(...parts: string[]): string {
  const hash = createHash('sha256').update([business.name, ...parts].join('\u0000')).digest('hex')
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
}

const businessId = idOf('business')
const clientId = idOf('client')
const priceListId = idOf('price list')

const need = (row: Row, name: string): string => {
  const value = row[name]
  if (value === undefined) throw new Error(`The file has no column "${name}".`)
  return value
}

/** A name without marks, case or punctuation, to match a photo to its product. */
const plain = (name: string) => name.normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\p{M}/gu, '').trim().toLowerCase()

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

const catalog = readCsv(join(root, business.files.catalog)).map((row) => ({
  id: idOf('product', need(row, 'no')),
  name: need(row, 'name'),
  category: need(row, 'category'),
  unit: need(row, 'unit'),
  price: parseMoney(need(row, 'price').replace(/\.0$/, '')),
  codes: need(row, 'codes').split('/').map((code) => code.trim()).filter((code) => code !== ''),
  why: need(row, 'why'),
}))

const categories = new Map(business.categories.map(([key]) => [key, idOf('category', key)]))
const productsOfCode = Map.groupBy(catalog.flatMap((product) => product.codes.map((code) => ({ code, product }))), ({ code }) => code)
/** A code that names one product only, and the product. */
const productOfCode = new Map([...productsOfCode].flatMap(([code, found]) => (found.length === 1 && found[0] ? [[code, found[0].product] as const] : [])))

const photoFolder = join(root, business.files.photos)
const photoOfName = new Map(readCsv(join(photoFolder, 'images.csv')).map((row) => [plain(need(row, 'description')), need(row, 'image_filename')]))

const products = catalog.map((product) => {
  const [code] = product.codes
  const clearCode = product.codes.length === 1 && code !== undefined && productOfCode.has(code) ? code : null
  const notes = [
    product.why,
    product.codes.length > 1 ? `Several item codes: ${product.codes.join(', ')}` : '',
    product.codes.length === 1 && clearCode === null ? `Item code ${code} is on another product too` : '',
    'Spanish name is the English one',
  ].filter((note) => note !== '')
  const photo = photoOfName.get(plain(product.name))
  const categoryId = categories.get(product.category)
  if (!categoryId) throw new Error(`"${product.category}" is not among the categories.`)
  const read = readPack(product.name, product.unit)
  const shown = hasPack(read.pack) ? packUnit(read.pack) : { en: product.unit, es: product.unit }
  return {
    ...product,
    shownName: read.name,
    sourceName: read.from === 'name' ? product.name : null,
    pack: read.pack,
    shown,
    itemCode: clearCode,
    note: notes.join(' | '),
    categoryId,
    photo: photo && existsSync(join(photoFolder, photo)) ? photo : undefined,
  }
})

// ---------------------------------------------------------------------------
// Past invoices, and the order behind each
// ---------------------------------------------------------------------------

const locations = new Map(business.locations.map((location) => [location.key, { ...location, id: idOf('location', location.key) }]))

const invoices = [...Map.groupBy(readCsv(join(root, business.files.lines)), (row) => need(row, 'invoice'))].map(([number, rows]) => {
  const [first] = rows
  if (!first) throw new Error(`Invoice ${number} has no lines.`)
  const location = locations.get(need(first, 'hospital'))
  if (!location) throw new Error(`Invoice ${number} is for an unknown location.`)
  const date = need(first, 'date')
  if (rows.some((row) => row.date !== date || row.hospital !== first.hospital)) throw new Error(`Invoice ${number} has two dates or two locations.`)
  const lines = rows.map((row, position) => {
    const unitPrice = parseMoney(Number(need(row, 'price')).toFixed(2))
    const quantity = parseQuantity(String(Number(need(row, 'qty'))))
    const amount = lineAmount(unitPrice, quantity)
    if (amount !== parseMoney(Number(need(row, 'amount')).toFixed(2))) throw new Error(`Invoice ${number}, line ${position + 1}: the amount is not price times quantity.`)
    const code = need(row, 'code')
    return { position, code, product: productOfCode.get(code), description: need(row, 'desc'), quantity, unitPrice, amount }
  })
  return { number, location, date, lines, id: idOf('invoice', number), orderId: idOf('order', number), total: sumCents(lines.map((line) => line.amount)) }
})

/** An order has each product once: a product billed twice at one price is one line, and at another price a written-in one. */
function orderItems({ number, lines }: (typeof invoices)[number]) {
  const items: { id: string; position: number; productId: string | null; name: string; unit: string; quantity: number; price: number }[] = []
  for (const { position, product, description, quantity, unitPrice } of lines) {
    const same = product && items.find((item) => item.productId === product.id)
    if (same && same.price === unitPrice) {
      same.quantity += quantity
      continue
    }
    items.push({
      id: idOf('order item', number, String(position)),
      position,
      productId: product && !same ? product.id : null,
      name: product ? product.name : description,
      unit: product?.unit ?? '',
      quantity,
      price: unitPrice,
    })
  }
  return items
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** Rows as a table in SQL: the JSON is quoted whole, so no value can be read as SQL. */
function rows(values: unknown[], columns: string): string {
  return `jsonb_to_recordset($import$${JSON.stringify(values)}$import$::jsonb) as r(${columns})`
}

const setup = `
insert into public.businesses (id, name, address, email, phone)
  select id, name, address, email, phone from ${rows([{ id: businessId, ...business }], 'id uuid, name text, address text[], email text, phone text')}
  on conflict (id) do nothing;
insert into public.business_settings (business_id) values ('${businessId}') on conflict do nothing;
insert into public.price_lists (id, business_id, name)
  select id, '${businessId}', name from ${rows([{ id: priceListId, name: business.priceList }], 'id uuid, name text')} on conflict (id) do nothing;
insert into public.clients (id, business_id, name, price_list_id)
  select id, '${businessId}', name, '${priceListId}' from ${rows([{ id: clientId, name: business.client }], 'id uuid, name text')} on conflict (id) do nothing;
insert into public.client_settings (client_id, business_id) values ('${clientId}', '${businessId}') on conflict do nothing;
insert into public.locations (id, business_id, client_id, name, address, bill_to)
  select id, '${businessId}', '${clientId}', name, address, "billTo" from ${rows([...locations.values()], 'id uuid, name text, address text[], "billTo" text[]')}
  on conflict (id) do nothing;
insert into public.categories (id, business_id, name_en, name_es, position)
  select id, '${businessId}', en, es, position from ${rows(business.categories.map(([key, en, es], position) => ({ id: categories.get(key), en, es, position })), 'id uuid, en text, es text, position int')}
  on conflict (id) do nothing;
insert into public.products (id, business_id, category_id, item_code, name_en, name_es, unit_en, unit_es, photo_path,
    sell_unit, pack_count, pack_size, pack_size_unit, source_name)
  select id, '${businessId}', category, code, name, name, unit_en, unit_es, photo, sell_unit, pack_count, pack_size, pack_size_unit, source_name from ${rows(
    products.map(({ id, categoryId, itemCode, shownName, shown, photo, pack, sourceName }) => ({
      id,
      category: categoryId,
      code: itemCode,
      name: shownName,
      unit_en: shown.en,
      unit_es: shown.es,
      photo: photo ? `${businessId}/${id}.webp` : null,
      sell_unit: pack?.sellUnit ?? null,
      pack_count: pack?.count ?? null,
      pack_size: pack?.size ?? null,
      pack_size_unit: pack?.sizeUnit ?? null,
      source_name: sourceName,
    })),
    'id uuid, category uuid, code text, name text, unit_en text, unit_es text, photo text, sell_unit text, pack_count int, pack_size numeric, pack_size_unit text, source_name text',
  )}
  on conflict (id) do nothing;
insert into public.product_reviews (product_id, business_id, note)
  select id, '${businessId}', note from ${rows(products.map(({ id, note }) => ({ id, note })), 'id uuid, note text')} on conflict do nothing;
insert into public.price_list_items (price_list_id, product_id, business_id, price_cents)
  select '${priceListId}', id, '${businessId}', price from ${rows(products.map(({ id, price }) => ({ id, price })), 'id uuid, price int')} on conflict do nothing;
`

/** An issued invoice is locked, so one that is already there is left alone, with its lines. */
function history(batch: typeof invoices): string {
  const orders = batch.map(({ orderId, location, number, date }) => ({ id: orderId, location: location.id, number, date }))
  const items = batch.flatMap((invoice) => orderItems(invoice).map((item) => ({ ...item, order: invoice.orderId, location: invoice.location.id })))
  const headers = batch.map(({ id, orderId, location, number, date, total }) => ({
    id, order: orderId, location: location.id, number, date, total,
    billTo: { name: location.billTo[0], address: location.billTo.slice(1) },
    shipTo: { name: location.name, address: location.address },
  }))
  const lines = batch.flatMap((invoice) =>
    invoice.lines.map(({ position, code, product, description, quantity, unitPrice, amount }) => ({
      id: idOf('invoice item', invoice.number, String(position)),
      invoice: invoice.id, location: invoice.location.id, position, code, product: product?.id ?? null, description, quantity, price: unitPrice, amount,
    })),
  )
  return `
create temp table new_invoices on commit drop as
  select id from ${rows(headers, 'id uuid')} where not exists (select 1 from public.invoices i where i.id = r.id);
insert into public.orders (id, business_id, client_id, location_id, reference, status, source, placed_by_name, placed_by_email, sent_at, delivery_date, confirmed_at, delivered_at)
  select id, '${businessId}', '${clientId}', location, number, 'delivered', 'import', '', '', date - interval '9 hours', date, date + interval '10 hours', date + interval '15 hours'
  from ${rows(orders, 'id uuid, location uuid, number text, date date')} on conflict (id) do nothing;
insert into public.order_items (id, business_id, order_id, location_id, position, product_id, name_en, name_es, unit_en, unit_es, quantity, unit_price_cents)
  select id, '${businessId}', "order", location, position, "productId", name, name, unit, unit, quantity, price
  from ${rows(items, 'id uuid, "order" uuid, location uuid, position int, "productId" uuid, name text, unit text, quantity int, price int')} on conflict (id) do nothing;
insert into public.invoices (id, business_id, client_id, location_id, order_id, number, date, ship_date, bill_to, ship_to, total_cents, imported, issued_at)
  select id, '${businessId}', '${clientId}', location, "order", number, date, date, "billTo", "shipTo", total, true, date + interval '10 hours'
  from ${rows(headers, 'id uuid, "order" uuid, location uuid, number text, date date, "billTo" jsonb, "shipTo" jsonb, total bigint')} where id in (select id from new_invoices);
insert into public.invoice_items (id, business_id, invoice_id, location_id, position, product_id, item_code, description, quantity, unit_price_cents, amount_cents)
  select id, '${businessId}', invoice, location, position, product, code, description, quantity, price, amount
  from ${rows(lines, 'id uuid, invoice uuid, location uuid, position int, product uuid, code text, description text, quantity int, price int, amount bigint')} where invoice in (select id from new_invoices);
`
}

function supabase(...args: string[]): void {
  const { status, stdout, stderr } = spawnSync('npx', ['--yes', 'supabase', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  // The tool says what went wrong in its output, not in its errors.
  if (status !== 0) throw new Error(`supabase ${args[0]} ${args[1]} failed: ${(stdout + stderr).slice(-1500)}`)
}

/** The records, each batch in a transaction of its own, so a failure leaves nothing half done. */
function run(statements: string): void {
  const folder = mkdtempSync(join(tmpdir(), 'import-'))
  try {
    writeFileSync(join(folder, 'import.sql'), `begin;\n${statements}\ncommit;\n`, { mode: 0o600 })
    supabase('db', 'query', '--remote', '--yes', '-f', join(folder, 'import.sql'))
  } finally {
    rmSync(folder, { recursive: true })
  }
}

const allLines = invoices.flatMap(({ lines }) => lines)
console.log(`${business.locations.length} locations, ${products.length} products (${products.filter(({ itemCode }) => itemCode).length} with a clear code, ${products.filter(({ photo }) => photo).length} with a photo, ${products.filter(({ pack }) => pack).length} with a pack read)`)
console.log(`${invoices.length} invoices, ${allLines.length} lines, ${allLines.filter(({ product }) => product).length} of a known product, total ${(sumCents(invoices.map(({ total }) => total)) / 100).toFixed(2)}`)

if (mode === '--apply') {
  run(setup)
  for (let at = 0; at < invoices.length; at += 25) run(history(invoices.slice(at, at + 25)))
  const folder = mkdtempSync(join(tmpdir(), 'photos-'))
  try {
    mkdirSync(join(folder, businessId))
    for (const { id, photo } of products) if (photo) copyFileSync(join(photoFolder, photo), join(folder, businessId, `${id}.webp`))
    supabase('storage', 'cp', '--experimental', '--remote', '--yes', '-r', '-j', '4', join(folder, businessId), 'ss:///product-photos/')
  } finally {
    rmSync(folder, { recursive: true })
  }
  console.log('Done.')
}
