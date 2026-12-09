import { describe, expect, it } from 'vitest'

import { ERROR_TEXT_LIMIT, scrubErrorText } from '../errorText.ts'

describe('text for the error tracker', () => {
  it('hides email addresses and phone numbers', () => {
    expect(scrubErrorText('Votel refused chef.ana+lamo@example.com at +1 (305) 555-0100')).toBe('Votel refused [email] at [phone]')
    expect(scrubErrorText('WhatsApp to 13055550100 failed')).toBe('WhatsApp to [phone] failed')
  })

  it('keeps short numbers, codes and statuses', () => {
    expect(scrubErrorText('status 502 after 3 tries, code 23505, invoice 1042')).toBe('status 502 after 3 tries, code 23505, invoice 1042')
  })

  it('never sends more than the limit', () => {
    const text = scrubErrorText('x'.repeat(5000))
    expect(text).toHaveLength(ERROR_TEXT_LIMIT)
    expect(text.endsWith('…')).toBe(true)
  })
})
