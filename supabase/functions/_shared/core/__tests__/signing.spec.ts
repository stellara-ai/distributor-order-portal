import { describe, expect, it } from 'vitest'

import { signatureAhead } from '../signing'

const early = { outcome: 'signed_early' as const, signedAt: '2026-12-04T19:20:00Z' }

describe('the signature an invoice was given before its delivery', () => {
  it('counts for the invoice issued now', () => {
    expect(signatureAhead({ status: 'confirmed', confirmedAt: '2026-12-04T15:27:00Z', signed: [early] })).toBe(early)
  })

  it('counts no more once the invoice was voided or revised and the order confirmed again', () => {
    expect(signatureAhead({ status: 'confirmed', confirmedAt: '2026-12-04T20:00:00Z', signed: [early] })).toBeUndefined()
  })

  it('is nothing to wait on once the order is delivered', () => {
    expect(signatureAhead({ status: 'delivered', confirmedAt: '2026-12-04T15:27:00Z', signed: [early, { outcome: 'not_checked', signedAt: '2026-12-05T14:00:00Z' }] })).toBeUndefined()
  })

  it('a signature given at the door is not one given before', () => {
    expect(signatureAhead({ status: 'confirmed', confirmedAt: '2026-12-04T15:27:00Z', signed: [{ outcome: 'all_received', signedAt: '2026-12-04T19:20:00Z' }] })).toBeUndefined()
  })
})
