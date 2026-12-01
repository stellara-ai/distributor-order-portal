/**
 * A product's name or unit as a distributor's catalog writes it ("APPLE GRANNY SMITH X FNCY 113 CT")
 * shown in normal capitals ("Apple Granny Smith X Fncy 113 CT"), which reads faster and takes less
 * room on a phone. Only text written entirely in capitals changes; a name the business wrote in
 * mixed case is shown as written. Words with a digit (113, 12IN, 2/1.5LB) and units (LB, CT, OZ…)
 * stay in capitals. A number and the unit after it never part at a line's end ("113 CT").
 * Display only: the catalog, search and invoices keep the original.
 */
const units = new Set(['LB', 'LBS', 'OZ', 'CT', 'CS', 'DZ', 'GAL', 'PK', 'PKG', 'EA', 'KG', 'QT', 'PT', 'X', 'XL', 'IQF', 'USDA', 'BBQ'])
const small = new Set(['of', 'and', 'with', 'in', 'for', 'de', 'del', 'y', 'con', 'en', 'para', 'la', 'el', 'los', 'las'])

function word(token: string, first: boolean): string {
  if (/\d/.test(token) || units.has(token.replace(/[^A-Z]/g, ''))) return token
  const lower = token.toLocaleLowerCase()
  if (!first && small.has(lower)) return lower
  // Each part of "HEAT-PRESSED" or "SALT/PEPPER" starts with a capital.
  return lower.replace(/(^|[-/(])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase())
}

// A number, then a space, then a unit: the space becomes one that does not break.
const numberUnit = /(\d[^\s]*)\s+(?=(?:lbs?|oz|ct|cs|dz|gal|pk|pkg|ea|kg|qt|pt|in|u|g|ml)\b)/giu

function capitals(text: string): string {
  if (!/\p{Lu}/u.test(text) || /\p{Ll}/u.test(text)) return text
  return text
    .split(/(\s+)/)
    .map((token, index) => (/^\s+$/.test(token) ? token : word(token, index === 0)))
    .join('')
}

export function displayCase(text: string): string {
  return capitals(text).replace(numberUnit, '$1\u00a0')
}
