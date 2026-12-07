import { describe, expect, it } from 'vitest'

import { howToReach } from '../contacts.ts'
import { formatPhone } from '../phone.ts'

describe('how the office reaches the person who sent an order', () => {
  const location = { phone: '+13055550100', email: 'kitchen@example.com' }

  it('uses the person’s own phone and email when they have them', () => {
    expect(howToReach({ phone: '+13055550142', email: 'maria@example.com' }, location)).toEqual({
      phone: { value: '+13055550142', fromLocation: false },
      email: { value: 'maria@example.com', fromLocation: false },
    })
  })

  it('falls back to the location’s phone, and says so', () => {
    expect(howToReach({ email: 'luis@example.com' }, location).phone).toEqual({ value: '+13055550100', fromLocation: true })
  })

  it('falls back to the location’s email, and says so', () => {
    expect(howToReach({ phone: '+13055550142' }, location).email).toEqual({ value: 'kitchen@example.com', fromLocation: true })
  })

  it('offers no phone when neither the person nor the location has one', () => {
    expect(howToReach({ email: 'luis@example.com' }, { email: 'kitchen@example.com' }).phone).toBeUndefined()
  })

  it('treats a blank value as missing', () => {
    expect(howToReach({ phone: '  ', email: '' }, location)).toEqual({
      phone: { value: '+13055550100', fromLocation: true },
      email: { value: 'kitchen@example.com', fromLocation: true },
    })
  })
})

describe('a phone number as people read it', () => {
  it('writes a US number the way it is said', () => {
    expect(formatPhone('+13055550142')).toBe('(305) 555-0142')
  })

  it('leaves any other number as it was stored', () => {
    expect(formatPhone('+525512345678')).toBe('+525512345678')
  })
})
