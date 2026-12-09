import { describe, expect, it } from 'vitest'

import { scrubCrumb, scrubEvent } from '../errorTracking'

describe('what the browser sends to Sentry', () => {
  it('takes email addresses, phone numbers and the person out of an error', () => {
    const event = scrubEvent({
      type: undefined,
      message: 'Could not text +1 305 555 0100',
      exception: { values: [{ type: 'Error', value: 'No account for ana@example.com' }] },
      request: { url: 'https://portal.example.com/office/customers?q=ana@example.com' },
      user: { id: 'u1', email: 'ana@example.com' },
    })
    expect(event.message).toBe('Could not text [phone]')
    expect(event.exception?.values?.[0]?.value).toBe('No account for [email]')
    expect(event.request?.url).toBe('https://portal.example.com/office/customers?q=[email]')
    expect(event.user).toBeUndefined()
  })

  it('keeps what the console said on the device, and scrubs the addresses called', () => {
    expect(scrubCrumb({ category: 'console', message: 'ana@example.com' })).toBeNull()
    expect(scrubCrumb({ category: 'fetch', data: { url: 'https://x.supabase.co/rest/v1/people?email=eq.ana@example.com' } })?.data?.url).toBe('https://x.supabase.co/rest/v1/people?email=[email]')
  })
})
