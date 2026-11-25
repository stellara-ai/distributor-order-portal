import { describe, expect, it } from 'vitest'

import { initials, personColor, personColors } from '../person'

const email = 'ana@example.com'
const light = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0)

describe('the person in the bar', () => {
  it.each([
    ['Ana Ruiz', 'AR'],
    ['ana maría de la cruz', 'AC'],
    ['  Ana  ', 'A'],
    ['Ángel Ñúñez', 'ÁÑ'],
    ['', 'A'],
  ])('shows the initials of "%s"', (name, wanted) => expect(initials({ name, email })).toBe(wanted))

  it('shows nothing while nobody is known', () => expect(initials({ name: '', email: '' })).toBe(''))

  it('keeps one colour for one person', () => {
    expect(personColor({ name: 'Ana', email })).toBe(personColor({ name: 'Ana Ruiz', email: 'ANA@example.com' }))
  })

  it.each(personColors)('can be read in white on %s', (color) => expect(1.05 / (light(color) + 0.05)).toBeGreaterThanOrEqual(4.5))
})
