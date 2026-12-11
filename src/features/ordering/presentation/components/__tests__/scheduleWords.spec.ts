import { describe, expect, it } from 'vitest'

import { sayDays } from '../scheduleWords'

describe('saying a favorite’s days', () => {
  it('lists days Monday first', () => {
    expect(sayDays([4, 1], 'en')).toBe('Mon, Thu')
  })
  it('says three days or more in a row as one span', () => {
    expect(sayDays([1, 2, 3, 4, 5], 'en')).toBe('Mon–Fri')
    expect(sayDays([0, 2, 4, 5, 6], 'en')).toBe('Tue, Thu–Sun')
    expect(sayDays([1, 2], 'es')).toBe('lun, mar')
  })
})
