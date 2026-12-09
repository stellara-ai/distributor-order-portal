/**
 * How a product is packed, as fields of its own (owner, 2026-12-09) instead of text inside its name or
 * unit: what it is sold by (a case, a flat, a bag), how many are inside, and the size of each with its
 * unit. "6/3 LB CASE" is a case of 6, each 3 lb. Where a product has them, its unit is written from them
 * in both languages ("Case · 6 × 3 lb", "Caja · 6 × 3 lb"), so every screen, order and invoice reads the
 * same words. A business's catalog may still say it in text: the import reads that text, proposes the
 * fields, and keeps the name it came with for matching; what it cannot read is listed for the office.
 */

export const sellUnits = ['case', 'box', 'flat', 'bag', 'sack', 'tray', 'bunch', 'dozen', 'each', 'gallon', 'pound'] as const
export type SellUnit = (typeof sellUnits)[number]
export const sizeUnits = ['lb', 'oz', 'kg', 'g', 'gal', 'qt', 'l', 'ml', 'ct'] as const
export type SizeUnit = (typeof sizeUnits)[number]

export interface Pack {
  /** What it is sold by; none where only its size is known. */
  sellUnit: SellUnit | null
  /** How many are inside (the 6 of "6/3 LB"); none for one. */
  count: number | null
  /** The size of each (the 3 of "6/3 LB"), with its unit. */
  size: number | null
  sizeUnit: SizeUnit | null
}

export const noPack: Pack = { sellUnit: null, count: null, size: null, sizeUnit: null }

/** Whether any of it is known. */
export const hasPack = (pack: Pack | undefined): pack is Pack => !!pack && (pack.sellUnit !== null || pack.size !== null || pack.count !== null)

export const sellWords: Record<SellUnit, { en: string; es: string }> = {
  case: { en: 'Case', es: 'Caja' },
  box: { en: 'Box', es: 'Caja' },
  flat: { en: 'Flat', es: 'Bandeja' },
  bag: { en: 'Bag', es: 'Bolsa' },
  sack: { en: 'Sack', es: 'Saco' },
  tray: { en: 'Tray', es: 'Bandeja' },
  bunch: { en: 'Bunch', es: 'Manojo' },
  dozen: { en: 'Dozen', es: 'Docena' },
  each: { en: 'Each', es: 'Unidad' },
  gallon: { en: 'Gallon', es: 'Galón' },
  pound: { en: 'Pound', es: 'Libra' },
}

export const sizeWords: Record<SizeUnit, { en: string; es: string }> = {
  lb: { en: 'lb', es: 'lb' },
  oz: { en: 'oz', es: 'oz' },
  kg: { en: 'kg', es: 'kg' },
  g: { en: 'g', es: 'g' },
  gal: { en: 'gal', es: 'gal' },
  qt: { en: 'qt', es: 'qt' },
  l: { en: 'L', es: 'L' },
  ml: { en: 'mL', es: 'mL' },
  ct: { en: 'ct', es: 'u.' },
}

const number = (value: number, language: 'en' | 'es') => new Intl.NumberFormat(language === 'es' ? 'es-US' : 'en-US', { maximumFractionDigits: 3 }).format(value)

/** The pack in words: "Case · 6 × 3 lb", "Case · 50 lb", "Flat · 12 × 6 oz", "Each". Empty when nothing is known. */
export function packText(pack: Pack, language: 'en' | 'es'): string {
  const size = pack.size !== null ? `${number(pack.size, language)}${pack.sizeUnit ? ` ${sizeWords[pack.sizeUnit][language]}` : ''}` : ''
  const inside = pack.count !== null && pack.count > 1 ? (size ? `${number(pack.count, language)} × ${size}` : `${number(pack.count, language)} ${sizeWords.ct[language]}`) : size
  const sold = pack.sellUnit ? sellWords[pack.sellUnit][language] : ''
  return [sold, inside].filter((part) => part !== '').join(' · ')
}

/** The unit in both languages, from the pack. */
export const packUnit = (pack: Pack): { en: string; es: string } => ({ en: packText(pack, 'en'), es: packText(pack, 'es') })

const SELL_WORDS: [RegExp, SellUnit][] = [
  [/\b(CASES?|CS|CJ|CAJAS?)\b/i, 'case'],
  [/\b(BOX(ES)?|BX)\b/i, 'box'],
  [/\b(FLATS?)\b/i, 'flat'],
  [/\b(BAGS?|BG)\b/i, 'bag'],
  [/\b(SACKS?|SK)\b/i, 'sack'],
  [/\b(TRAYS?)\b/i, 'tray'],
  [/\b(BUNCH(ES)?|BU|BN)\b/i, 'bunch'],
  [/\b(DOZEN|DZ)\b/i, 'dozen'],
  [/\b(EACH|EA|UNITS?)\b/i, 'each'],
  [/\b(GALLONS?)\b/i, 'gallon'],
]
const SIZE_UNIT: Record<string, SizeUnit> = { LB: 'lb', LBS: 'lb', '#': 'lb', OZ: 'oz', KG: 'kg', G: 'g', GAL: 'gal', QT: 'qt', L: 'l', ML: 'ml', CT: 'ct', HEAD: 'ct', HD: 'ct' }
/** "6/3 LB", "2/1.5LB", "50 LB", "200 CT", "2/5#", "12 HEAD": an optional count and a slash, a size, and its unit. */
const SIZE = /(?:\b(\d{1,4})\s*\/\s*)?\b(\d{1,5}(?:\.\d{1,3})?)\s*(?:(LBS?|OZ|KG|GAL|QT|ML|CT|HEAD|HD|G|L)\b|(#))/i
/** A unit that is the pound alone ("LB"): sold by the pound. */
const BY_THE_POUND = /^\s*(LBS?|POUNDS?|#)\s*$/i

function sizeIn(text: string): { count: number | null; size: number; sizeUnit: SizeUnit; at: number; length: number } | undefined {
  const found = SIZE.exec(text)
  if (!found) return undefined
  const sizeUnit = SIZE_UNIT[(found[3] ?? found[4] ?? '').toUpperCase()]
  if (!sizeUnit) return undefined
  // "05 PT", "05 LB": a size written with a leading zero is unclear.
  if (/^0\d/.test(found[2] ?? '')) return undefined
  const count = found[1] ? Number(found[1]) : null
  const size = Number(found[2])
  // "35/40 LBS" is a weight from 35 to 40, not 35 of 40 lb: a range is not a pack.
  if (count !== null && count >= 10 && count < size && sizeUnit !== 'ct') return undefined
  // "200 CT" is a count of 200, not a size.
  if (sizeUnit === 'ct' && count === null) return { count: size, size: 0, sizeUnit, at: found.index, length: found[0].length }
  return { count, size, sizeUnit, at: found.index, length: found[0].length }
}

const sellIn = (text: string): SellUnit | null => (BY_THE_POUND.test(text) ? 'pound' : (SELL_WORDS.find(([pattern]) => pattern.test(text))?.[1] ?? null))
/** A selling word closing a name ("LIQUID EGGS CJ"). */
const SELL_AT_END = /\s+(CS|CJ|CASE|CAJA)\s*$/i
const samePack = (one: Pack, other: Pack) => one.count === other.count && one.size === other.size && one.sizeUnit === other.sizeUnit
const packOf = (sellUnit: SellUnit | null, found: NonNullable<ReturnType<typeof sizeIn>>): Pack =>
  found.size === 0 ? { sellUnit, count: found.count, size: null, sizeUnit: null } : { sellUnit, count: found.count, size: found.size, sizeUnit: found.sizeUnit }
/** The name with the size found in it taken out, a selling word right after it too ("2/6 LB CS"). */
function without(name: string, found: NonNullable<ReturnType<typeof sizeIn>>): string {
  const after = name.slice(found.at + found.length).replace(/^\s*(CASES?|CS|CJ|CAJAS?|FLATS?|BAGS?|BG|BOX(ES)?|BX|EA|EACH)\b/i, '')
  return `${name.slice(0, found.at)} ${after}`.replace(/\s+/g, ' ').trim()
}

/** What reading a product's name and unit found. */
export interface ReadPack {
  /** The pack read; none when nothing could be read. */
  pack?: Pack
  /** The name without the pack where the pack was in it ("BROCCOLI FLORETTES 6/3 LB" → "BROCCOLI FLORETTES"). */
  name: string
  /** Where the size was read from. */
  from?: 'unit' | 'name'
}

/**
 * The pack a catalog's own text says: the unit first ("6/3 LB CASE"), else the name ("LIME 200 CT"). A
 * pack read from the name is taken out of it when what is left is still a name. Nothing is guessed: a
 * text with no size and no selling word gives no pack.
 */
export function readPack(name: string, unit: string): ReadPack {
  const trimmed = name.trim()
  const inUnit = sizeIn(unit)
  if (inUnit) {
    const pack = packOf(sellIn(unit), inUnit)
    // The name saying the same pack again ("BERRY BLUEBERRY 3/18OZ", "3/18OZ CASE") loses it.
    const repeated = sizeIn(trimmed)
    const left = repeated && samePack(packOf(null, repeated), pack) && !/\d\s*$/.test(trimmed.slice(0, repeated.at)) ? without(trimmed, repeated) : trimmed
    return { pack, name: /\p{L}{3,}/u.test(left) ? left : trimmed, from: 'unit' }
  }
  const sold = sellIn(unit)
  const inName = sizeIn(trimmed)
  // A number just before it ("SEEDLESS 4 5CT") leaves it unclear: nothing is read from the name then.
  if (inName && !/\d\s*$/.test(trimmed.slice(0, inName.at))) {
    const left = without(trimmed, inName)
    if (/\p{L}{3,}/u.test(left)) return { pack: packOf(sold ?? sellIn(trimmed.slice(inName.at)), inName), name: left, from: 'name' }
  }
  if (sold) return { pack: { ...noPack, sellUnit: sold }, name: trimmed }
  // No size anywhere, but the name ends in a selling word: "LIQUID EGGS CJ".
  const closing = SELL_AT_END.exec(trimmed)
  if (closing && !inName) {
    const left = trimmed.slice(0, closing.index).trim()
    if (/\p{L}{3,}/u.test(left)) return { pack: { ...noPack, sellUnit: 'case' }, name: left, from: 'name' }
  }
  return { name: trimmed }
}
