import { describe, expect, it } from 'vitest'

import { hoursText } from '../hours'

describe('the hours of a time of day', () => {
  it('shows minutes only where there are some', () => {
    expect(hoursText({ from: '06:00', to: '12:00' })).toBe('6–12')
    expect(hoursText({ from: '11:30', to: '17:30' })).toBe('11:30–5:30')
    expect(hoursText({ from: '09:00', to: '11:30' })).toBe('9–11:30')
  })

  it('writes midnight as 12', () => {
    expect(hoursText({ from: '00:00', to: '11:00' })).toBe('12–11')
  })
})
