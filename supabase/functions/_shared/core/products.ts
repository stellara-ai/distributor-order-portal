/**
 * The business's products as the office keeps them (Negocio, Productos), and the spreadsheet they
 * go out as and come back in: one file of every product, opened in Excel or Google Sheets, changed
 * in bulk and imported again. The preview the office sees and the import the server runs are the
 * same plan, made here, so what the screen shows is what is saved.
 *
 * Each product has the business's own item code, which is required when a product is added or
 * changed (owner, 2026-11-30); products from before may still lack one until someone edits them.
 */
import * as z from 'zod'

import type { LocalizedText } from './order.ts'
import { hasPack, noPack, type Pack, packUnit, readPack, type SellUnit, sellUnits, sellWords, type SizeUnit, sizeUnits, sizeWords } from './packs.ts'

export interface ProductRecord {
  id: string
  /** The business's own code; null only on a product from before codes were required. */
  itemCode: string | null
  name: LocalizedText
  /** How it is sold, such as "Case · 40 lb": written from its pack where it has one, else as the catalog says it; may be empty. */
  unit: LocalizedText
  /** How it is packed, as fields; nothing known on a product whose pack was not read yet. */
  pack: Pack
  /** The office has set or checked its pack: a later import leaves it as it is. */
  packConfirmed: boolean
  /** What the business says about it, in each language; may be empty. */
  description: LocalizedText
  /** The name it came with from the catalog, kept for matching where the pack was taken out of it. */
  sourceName: string | null
  categoryId: string
  /** On the FDA's Food Traceability List (FSMA 204): its lot codes will be kept from receiving to the invoice. */
  traceability: boolean
  /** Offered to clients; an inactive product stays on past orders and invoices. */
  active: boolean
  /** Where its photo is kept: the large one, and the small one lists use (none on a photo from before the two sizes). */
  photo?: { large: string; thumb: string | null }
}

export interface CategoryRecord {
  id: string
  name: LocalizedText
}

export interface ProductBook {
  products: ProductRecord[]
  /** In the order the business lists them. */
  categories: CategoryRecord[]
  /** The business has a photo generator, so a photo can be generated. */
  photoGenerator?: boolean
}

/** A photo asked of the generator, while it is on its way or still waits for an answer. */
export interface PhotoRequest {
  id: string
  productId: string
  /** waiting: on its way; applied: taken at once (Undo); ready: waits for Keep or Discard. */
  status: 'waiting' | 'applied' | 'ready'
  photo?: { large: string; thumb: string }
  createdAt: string
}

/** A category by its id, or a new one by its name (in both languages until someone translates it). */
export type CategoryChoice = { id: string } | { name: string }

/** A product as it is saved: from the form, an agent, or one row of an import. */
export interface ProductValues {
  /** None for a new product. */
  id?: string
  itemCode: string
  name: LocalizedText
  unit: LocalizedText
  /** Its pack; left out, the product keeps the pack it has. */
  pack?: Pack
  /** Set by a person (the form, a file with pack columns, an agent): a later import's reading leaves it. Left out with a pack read from the catalog's text. */
  packConfirmed?: boolean
  /** Left out, the product keeps its description. */
  description?: LocalizedText
  /** The catalog's name, where reading took the pack out of it. */
  sourceName?: string
  category: CategoryChoice
  traceability: boolean
  active: boolean
}

export const codeMax = 30
export const nameMax = 120
export const unitMax = 60
export const descriptionMax = 500
/** The largest count or size a pack may say. */
export const packNumberMax = 100_000

/** A pack as the form, a file or an agent gives it: each part may be left empty. */
export const packInput = z.object({
  sellUnit: z.enum(sellUnits).nullable(),
  count: z.number().int().positive().max(packNumberMax).nullable(),
  size: z.number().positive().max(packNumberMax).nullable(),
  sizeUnit: z.enum(sizeUnits).nullable(),
})
  // A size needs its unit, and a unit its size.
  .refine((pack) => (pack.size === null) === (pack.sizeUnit === null), { message: 'size_unit' })

const text = (max: number) => z.string().trim().max(max)

/** A product as the form or an agent sends it. A Spanish name or unit left empty is the English one. */
export const productInput = z
  .object({
    id: z.uuid().optional(),
    itemCode: text(codeMax).min(1),
    name: z.object({ en: text(nameMax).min(1), es: text(nameMax).default('') }),
    unit: z.object({ en: text(unitMax).default(''), es: text(unitMax).default('') }),
    pack: packInput.optional(),
    description: z.object({ en: text(descriptionMax).default(''), es: text(descriptionMax).default('') }).optional(),
    category: z.union([z.object({ id: z.uuid() }), z.object({ name: text(80).min(1) })]),
    traceability: z.boolean(),
    active: z.boolean(),
  })
  .transform(
    (product): ProductValues => ({
      ...(product.id ? { id: product.id } : {}),
      itemCode: product.itemCode,
      name: { en: product.name.en, es: product.name.es || product.name.en },
      // A pack writes the unit in both languages; without one, the unit is as typed.
      unit: hasPack(product.pack) ? packUnit(product.pack) : { en: product.unit.en, es: product.unit.es || product.unit.en },
      ...(product.pack ? { pack: product.pack, packConfirmed: true } : {}),
      // A Spanish description left empty stays empty: the screens show the English one meanwhile.
      ...(product.description ? { description: product.description } : {}),
      category: product.category,
      traceability: product.traceability,
      active: product.active,
    }),
  )

/** Two codes are the same whatever their case or the spaces around them: "p agfn" is "P AGFN". */
export const codeKey = (code: string): string => code.trim().replace(/\s+/g, ' ').toUpperCase()

/** Another product already has this code. */
export const codeTaken = (book: ProductBook, code: string, except?: string): boolean =>
  book.products.some((product) => product.id !== except && product.itemCode !== null && codeKey(product.itemCode) === codeKey(code))

// ---------------------------------------------------------------------------
// The spreadsheet
// ---------------------------------------------------------------------------

/** The columns, in the order they are written. Only item_code and name_en must be in a file brought back. */
export const columns = [
  'item_code',
  'name_en',
  'name_es',
  'sell_unit',
  'pack_count',
  'pack_size',
  'pack_unit',
  'unit_en',
  'unit_es',
  'description_en',
  'description_es',
  'category',
  'traceability_list',
  'active',
  'id',
] as const
/** The columns that give a pack as fields: a file with any of them is read as the office's own. */
const packColumns = ['sell_unit', 'pack_count', 'pack_size', 'pack_unit'] as const
export type Column = (typeof columns)[number]

/** Reads a CSV file as Excel, Google Sheets and Numbers write it: commas or semicolons, quoted cells, any line ends. Rows left wholly empty are dropped. */
export function parseCsv(file: string): string[][] {
  const body = file.replace(/^﻿/, '')
  const firstLine = body.slice(0, body.search(/\r|\n|$/))
  const delimiter = [',', ';', '\t'].reduce((best, candidate) => (firstLine.split(candidate).length > firstLine.split(best).length ? candidate : best), ',')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let at = 0; at < body.length; at++) {
    const char = body[at]
    if (quoted) {
      if (char === '"' && body[at + 1] === '"') {
        cell += '"'
        at++
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && cell === '') quoted = true
    else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && body[at + 1] === '\n') at++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += char
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.map((cells) => cells.map(unguard)).filter((cells) => cells.some((cell) => cell.trim() !== ''))
}

// A cell starting with = + @ would run as a formula in a spreadsheet: it is written behind an
// apostrophe, which reading takes off again.
const formulaStart = /^[=+@\t\r]/
const guard = (cell: string) => (formulaStart.test(cell) ? `'${cell}` : cell)
const unguard = (cell: string) => (cell.startsWith("'") && formulaStart.test(cell.slice(1)) ? cell.slice(1) : cell)

/** Writes rows as a CSV that Excel opens with its accents intact (UTF-8 with its mark, Windows line ends). */
export function writeCsv(rows: readonly (readonly string[])[]): string {
  const quote = (cell: string) => (/[",\r\n;]|^\s|\s$/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell)
  return `﻿${rows.map((cells) => cells.map((cell) => quote(guard(cell))).join(',')).join('\r\n')}\r\n`
}

const yes = 'yes'
const no = 'no'

/** Every product as a spreadsheet: the header, then one row each, in the order the categories and names list them. */
export function productTable(book: ProductBook): string[][] {
  const category = new Map(book.categories.map((item, at) => [item.id, { name: item.name.en, at }]))
  const sorted = [...book.products].sort(
    (one, other) => (category.get(one.categoryId)?.at ?? 0) - (category.get(other.categoryId)?.at ?? 0) || one.name.en.localeCompare(other.name.en),
  )
  return [
    [...columns],
    ...sorted.map((product) => [
      product.itemCode ?? '',
      product.name.en,
      product.name.es,
      product.pack.sellUnit ?? '',
      product.pack.count === null ? '' : String(product.pack.count),
      product.pack.size === null ? '' : String(product.pack.size),
      product.pack.sizeUnit ?? '',
      product.unit.en,
      product.unit.es,
      product.description.en,
      product.description.es,
      category.get(product.categoryId)?.name ?? '',
      product.traceability ? yes : no,
      product.active ? yes : no,
      product.id,
    ]),
  ]
}

// ---------------------------------------------------------------------------
// Bringing a spreadsheet back
// ---------------------------------------------------------------------------

/** Why a row (or the whole file) cannot be imported. */
export type ImportProblem =
  | 'no_rows'
  | 'too_many_rows'
  | 'missing_column'
  | 'code_missing'
  | 'code_too_long'
  | 'code_repeated'
  | 'code_taken'
  | 'name_missing'
  | 'name_too_long'
  | 'unit_too_long'
  | 'description_too_long'
  | 'pack_unknown'
  | 'pack_number'
  | 'category_missing'
  | 'yes_no'
  | 'unknown_id'
  | 'product_repeated'

export type ProductField = 'itemCode' | 'name' | 'unit' | 'pack' | 'description' | 'category' | 'traceability' | 'active'

export interface ImportRow {
  /** Its line in the file, the header being line 1. */
  line: number
  kind: 'add' | 'change' | 'same' | 'error'
  problems: ImportProblem[]
  /** What it names, to say which row is which. */
  code: string
  name: string
  /** For a change: what differs from the product as it is. */
  changed: ProductField[]
  /** What is saved, for a row that adds or changes a product. */
  values?: ProductValues
}

export interface ImportPlan {
  /** Problems with the file as a whole; none when the rows could be read. */
  problems: ImportProblem[]
  rows: ImportRow[]
  /** Categories the file names that the business does not have yet: made by the import. */
  newCategories: string[]
  counts: Record<ImportRow['kind'], number>
}

/** The most rows one import takes. */
export const importMax = 5000

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
/** A selling unit as a file may say it: its code, or its word in either language ("Caja" is a case). */
const sellUnitNamed = (value: string): SellUnit | undefined =>
  sellUnits.find((unit) => fold(unit) === fold(value)) ?? sellUnits.find((unit) => fold(sellWords[unit].en) === fold(value) || fold(sellWords[unit].es) === fold(value))
const sizeAliases: Record<string, SizeUnit> = { lbs: 'lb', libra: 'lb', libras: 'lb', u: 'ct', 'u.': 'ct', count: 'ct' }
const sizeUnitNamed = (value: string): SizeUnit | undefined => sizeUnits.find((unit) => unit === fold(value) || fold(sizeWords[unit].es) === fold(value)) ?? sizeAliases[fold(value)]
/** A number as a file may write it, with a point or a comma; undefined when it is not one. */
const numberIn = (value: string): number | undefined => {
  const said = Number(value.replace(',', '.'))
  return value !== '' && Number.isFinite(said) ? said : undefined
}

const yesNo = (value: string): boolean | undefined => {
  const said = fold(value)
  if (['yes', 'y', 'si', 's', 'true', '1', 'x'].includes(said)) return true
  if (['no', 'n', 'false', '0'].includes(said)) return false
  return undefined
}

/**
 * What importing this spreadsheet would do: each row adds a product, changes one, leaves one as it
 * is, or cannot be imported, and why. A row finds its product by the id the export wrote, else by
 * its item code. A column left out of the file, or a cell left empty, keeps what the product has;
 * a new product takes no for traceability and yes for active. Nothing is imported while any row
 * has a problem, so a file is never half brought in.
 *
 * The pack: a file with pack columns (the office's own, as exported) gives it as fields, which then
 * count as checked. A file without them (a catalog from elsewhere) has it read from each row's name
 * and unit, taken out of the name where it was there; what is read is a proposal the office checks,
 * and it never replaces a pack someone already set.
 */
export function planImport(book: ProductBook, table: readonly (readonly string[])[]): ImportPlan {
  const counts = { add: 0, change: 0, same: 0, error: 0 }
  const [header, ...body] = table
  if (!header || body.length === 0) return { problems: ['no_rows'], rows: [], newCategories: [], counts }
  if (body.length > importMax) return { problems: ['too_many_rows'], rows: [], newCategories: [], counts }
  const at = new Map<Column, number>()
  header.forEach((name, index) => {
    const column = columns.find((known) => known === fold(name).replace(/[\s-]+/g, '_'))
    if (column && !at.has(column)) at.set(column, index)
  })
  if (!at.has('item_code') || !at.has('name_en')) return { problems: ['missing_column'], rows: [], newCategories: [], counts }
  const filePacks = packColumns.some((column) => at.has(column))

  const byId = new Map(book.products.map((product) => [product.id, product]))
  const byCode = new Map(book.products.flatMap((product) => (product.itemCode === null ? [] : [[codeKey(product.itemCode), product] as const])))
  const categoryByName = new Map(book.categories.flatMap((category) => [[fold(category.name.en), category] as const, [fold(category.name.es), category] as const]))
  const newCategories = new Map<string, string>()
  const codesSeen = new Set<string>()
  const productsSeen = new Set<string>()

  const rows = body.map((cells, index): ImportRow => {
    /** The cell, trimmed; undefined when the file has no such column. */
    const cell = (column: Column) => {
      const position = at.get(column)
      return position === undefined ? undefined : (cells[position] ?? '').trim()
    }
    const problems: ImportProblem[] = []
    const code = cell('item_code') ?? ''
    const givenName = cell('name_en') ?? ''

    const givenId = cell('id') || undefined
    const byGivenId = givenId ? byId.get(givenId) : undefined
    if (givenId && !byGivenId) problems.push('unknown_id')
    const holder = code ? byCode.get(codeKey(code)) : undefined
    const target = byGivenId ?? (givenId ? undefined : holder)

    if (!code) problems.push('code_missing')
    else if (code.length > codeMax) problems.push('code_too_long')
    else if (codesSeen.has(codeKey(code))) problems.push('code_repeated')
    else if (holder && target && holder.id !== target.id) problems.push('code_taken')
    if (code) codesSeen.add(codeKey(code))
    if (target) {
      if (productsSeen.has(target.id)) problems.push('product_repeated')
      productsSeen.add(target.id)
    }

    const unitEnCell = cell('unit_en')
    let unitEn = unitEnCell === undefined ? (target?.unit.en ?? '') : unitEnCell
    const unitEsCell = cell('unit_es')
    let unitEs = unitEsCell === undefined ? (target?.unit.es ?? unitEn) : unitEsCell || unitEn

    // The pack, given as fields or read from the catalog's text.
    let nameEn = givenName
    let pack: { pack: Pack; packConfirmed: boolean; sourceName?: string } | undefined
    if (filePacks) {
      const given = packColumns.map((column) => cell(column) ?? '')
      if (given.some((value) => value !== '')) {
        const [sellCell = '', countCell = '', sizeCell = '', sizeUnitCell = ''] = given
        const sellUnit = sellCell ? sellUnitNamed(sellCell) : null
        const sizeUnit = sizeUnitCell ? sizeUnitNamed(sizeUnitCell) : null
        if (sellUnit === undefined || sizeUnit === undefined) problems.push('pack_unknown')
        const count = countCell ? numberIn(countCell) : null
        const size = sizeCell ? numberIn(sizeCell) : null
        const fits = (value: number | null | undefined, whole: boolean) => value === null || (value !== undefined && value > 0 && value <= packNumberMax && (!whole || Number.isInteger(value)))
        if (!fits(count, true) || !fits(size, false)) problems.push('pack_number')
        // A size needs its unit; a unit with no size says nothing.
        else if (size !== null && sizeUnit === null) problems.push('pack_unknown')
        pack = { pack: { sellUnit: sellUnit ?? null, count: count ?? null, size: size ?? null, sizeUnit: size ? (sizeUnit ?? null) : null }, packConfirmed: true }
      }
    } else if (givenName) {
      const read = readPack(givenName, unitEn)
      if (read.from === 'name') nameEn = read.name
      if (!target?.packConfirmed) pack = { pack: read.pack ?? noPack, packConfirmed: false, ...(read.from === 'name' ? { sourceName: givenName } : {}) }
    }
    // Where a product has a pack, its unit is written from it.
    const kept = pack?.pack ?? (target?.packConfirmed ? target.pack : undefined)
    if (hasPack(kept)) ({ en: unitEn, es: unitEs } = packUnit(kept))
    if (unitEn.length > unitMax || unitEs.length > unitMax) problems.push('unit_too_long')

    if (!nameEn) problems.push('name_missing')
    const nameEsCell = cell('name_es')
    const nameEs = nameEsCell === undefined ? (target?.name.es ?? nameEn) : nameEsCell || nameEn
    if (nameEn.length > nameMax || nameEs.length > nameMax) problems.push('name_too_long')

    const descriptionEnCell = cell('description_en')
    const descriptionEsCell = cell('description_es')
    const description =
      descriptionEnCell === undefined && descriptionEsCell === undefined
        ? undefined
        : { en: descriptionEnCell ?? target?.description.en ?? '', es: descriptionEsCell ?? target?.description.es ?? '' }
    if (description && (description.en.length > descriptionMax || description.es.length > descriptionMax)) problems.push('description_too_long')

    let category: CategoryChoice | undefined
    const categoryCell = cell('category')
    if (categoryCell) {
      const known = categoryByName.get(fold(categoryCell))
      if (known) category = { id: known.id }
      else {
        const name = newCategories.get(fold(categoryCell)) ?? categoryCell
        newCategories.set(fold(categoryCell), name)
        category = { name }
      }
    } else if (target) category = { id: target.categoryId }
    else problems.push('category_missing')

    const flag = (column: Column, kept: boolean | undefined, fallback: boolean) => {
      const given = cell(column)
      if (!given) return kept ?? fallback
      const said = yesNo(given)
      if (said === undefined) problems.push('yes_no')
      return said ?? kept ?? fallback
    }
    const traceability = flag('traceability_list', target?.traceability, false)
    const active = flag('active', target?.active, true)

    const line = index + 2
    const named = { line, code, name: nameEn || givenName }
    if (problems.length > 0 || !category) return { ...named, kind: 'error', problems: [...new Set(problems)], changed: [] }
    const values: ProductValues = {
      ...(target ? { id: target.id } : {}),
      itemCode: code,
      name: { en: nameEn, es: nameEs },
      unit: { en: unitEn, es: unitEs },
      ...pack,
      ...(description ? { description } : {}),
      category,
      traceability,
      active,
    }
    if (!target) return { ...named, kind: 'add', problems, changed: [], values }
    const changed = differences(target, values)
    return { ...named, kind: changed.length === 0 ? 'same' : 'change', problems, changed, values }
  })
  for (const row of rows) counts[row.kind]++
  return { problems: [], rows, newCategories: [...newCategories.values()], counts }
}

const packKey = (pack: Pack) => [pack.sellUnit, pack.count, pack.size, pack.sizeUnit].join('|')

/** What saving these values would change on the product. */
export function differences(product: ProductRecord, values: ProductValues): ProductField[] {
  const changed: ProductField[] = []
  if (product.itemCode !== values.itemCode) changed.push('itemCode')
  if (product.name.en !== values.name.en || product.name.es !== values.name.es) changed.push('name')
  if (product.unit.en !== values.unit.en || product.unit.es !== values.unit.es) changed.push('unit')
  if (values.pack && (packKey(product.pack) !== packKey(values.pack) || (values.packConfirmed === true && !product.packConfirmed))) changed.push('pack')
  if (values.description && (product.description.en !== values.description.en || product.description.es !== values.description.es)) changed.push('description')
  if (!('id' in values.category) || values.category.id !== product.categoryId) changed.push('category')
  if (product.traceability !== values.traceability) changed.push('traceability')
  if (product.active !== values.active) changed.push('active')
  return changed
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

/** Every product photo is square, saved twice: large for a product shown big, small for lists (a 40 px tile, sharp at 3x). */
export const photoSizes = { large: 512, thumb: 128 } as const

/** The most each size may weigh: far above what a WebP or JPEG of that size needs. */
export const photoMaxBytes = { large: 400_000, thumb: 80_000 } as const

export type PhotoType = 'webp' | 'jpg'

/** A WebP or a JPEG, by its first bytes: what the screen says it is does not count. */
export function photoType(bytes: Uint8Array): PhotoType | undefined {
  const at = (index: number, ...wanted: number[]) => wanted.every((byte, offset) => bytes[index + offset] === byte)
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp'
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpg'
  return undefined
}
