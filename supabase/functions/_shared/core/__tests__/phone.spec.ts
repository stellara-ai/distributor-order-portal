import { describe, expect, it } from 'vitest'

import { formatPhone, optionalPhone, requiredPhone, typingPhone, usPhone } from '../phone.ts'

describe('a phone typed', () => {
  it('takes shape as it is typed', () => {
    expect(typingPhone('')).toBe('')
    expect(typingPhone('3')).toBe('(3')
    expect(typingPhone('305')).toBe('(305')
    expect(typingPhone('3054')).toBe('(305) 4')
    expect(typingPhone('305469')).toBe('(305) 469')
    expect(typingPhone('3054691')).toBe('(305) 469-1')
    expect(typingPhone('3054691560')).toBe('(305) 469-1560')
  })

  it('drops the country code, anything that is not a digit, and digits past ten', () => {
    expect(typingPhone('+1 305 469 1560')).toBe('(305) 469-1560')
    expect(typingPhone('305.469.1560 ext')).toBe('(305) 469-1560')
    expect(typingPhone('30546915609')).toBe('(305) 469-1560')
    expect(typingPhone('+1 786 555')).toBe('(786) 555')
    expect(typingPhone('1')).toBe('')
  })

  it('shows a kept number the same way', () => {
    expect(typingPhone('+13054691560')).toBe('(305) 469-1560')
    expect(formatPhone('+13054691560')).toBe('(305) 469-1560')
  })
})

describe('a phone kept', () => {
  it('is +1 and ten digits, however it was typed', () => {
    for (const typed of ['3054691560', '(305) 469-1560', '305-469-1560', '+1 305 469 1560', '1-305-469-1560']) expect(usPhone(typed)).toBe('+13054691560')
  })

  it('refuses what is not a US number', () => {
    for (const typed of ['305469156', '0054691560', '+44 20 7946 0958', 'call me']) expect(usPhone(typed)).toBeUndefined()
  })

  it('may be left empty where it is optional, never where it is required', () => {
    expect(optionalPhone.parse('')).toBe('')
    expect(optionalPhone.parse(undefined)).toBe('')
    expect(optionalPhone.parse('(305) 469-1560')).toBe('+13054691560')
    expect(optionalPhone.safeParse('12345').success).toBe(false)
    expect(requiredPhone.safeParse('').success).toBe(false)
    expect(requiredPhone.parse('305-469-1560')).toBe('+13054691560')
  })
})
