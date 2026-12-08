/**
 * Money and quantity arithmetic, shared by the browser and the Edge Functions.
 *
 * Money is held as whole cents and quantities as whole thousandths, so no
 * amount ever depends on floating-point rounding. Pure functions, no I/O.
 */

/** A whole number of cents. May be negative (a credit). */
export type Cents = number

/** A whole number of thousandths of a unit: 1 case is 1000, half a case is 500. */
export type Thousandths = number

const MONEY_PATTERN = /^(-?)(\d+)(?:\.(\d{1,2}))?$/
const QUANTITY_PATTERN = /^(\d+)(?:\.(\d{1,3}))?$/

/** Reads a decimal amount such as "39.98" or "1,334.56" as whole cents. */
export function parseMoney(text: string): Cents {
  const match = MONEY_PATTERN.exec(text.trim().replaceAll(',', ''))
  if (!match) throw new RangeError(`Not a money amount: "${text}"`)
  const [, sign, whole = '0', fraction = ''] = match
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return sign === '-' ? -cents : cents
}

/** Reads a quantity such as "3", "0.5" or "12.375" as whole thousandths. */
export function parseQuantity(text: string): Thousandths {
  const match = QUANTITY_PATTERN.exec(text.trim())
  if (!match) throw new RangeError(`Not a quantity: "${text}"`)
  const [, whole = '0', fraction = ''] = match
  return Number(whole) * 1000 + Number(fraction.padEnd(3, '0'))
}

/** A quantity as people read it, in whole units: 5000 is "5", 500 is "0.5", 12375 is "12.375". */
export function sayQuantity(quantity: Thousandths): string {
  return String(Math.round(quantity) / 1000)
}

/** Unit price times quantity, rounded to the nearest cent with halves away from zero. */
export function lineAmount(unitPrice: Cents, quantity: Thousandths): Cents {
  if (!Number.isSafeInteger(unitPrice)) throw new RangeError('Unit price must be whole cents')
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError('Quantity must be whole thousandths, zero or more')
  }
  const product = Math.abs(unitPrice) * quantity
  const cents = Math.floor(product / 1000) + (product % 1000 >= 500 ? 1 : 0)
  return unitPrice < 0 ? -cents : cents
}

export function sumCents(amounts: readonly Cents[]): Cents {
  return amounts.reduce((total, amount) => total + amount, 0)
}

/** Shows an amount in US dollars, written the way the given language writes numbers. */
export function formatCents(amount: Cents, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(amount / 100)
}
