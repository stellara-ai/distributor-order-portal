import { describe, expect, it } from 'vitest'

import { checkDone, keptReasons, lineProblems, questionOf, reasonList, signatureAhead, signingRules } from '../signing'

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

describe('how a location signs', () => {
  it('signs as before until anyone chooses', () => {
    expect(signingRules({})).toEqual({ arrival: 'presets', reasons: [], checkItems: true, problemTypes: true })
  })

  it('takes the location’s answer, else its client’s, else the business’s', () => {
    const business = { arrival: 'reasons' as const, reasons: [{ name: 'Left at the door', needsLook: false }], checkItems: false, problemTypes: false }
    const security = [{ name: 'Received by security', needsLook: true }]
    expect(signingRules(business, { reasons: security }, { checkItems: true })).toEqual({ arrival: 'reasons', reasons: security, checkItems: true, problemTypes: false })
    expect(signingRules(business, { arrival: 'none' }, { arrival: 'presets' }).arrival).toBe('presets')
  })

  it('asks nothing where its list of reasons is empty', () => {
    expect(questionOf(signingRules({ arrival: 'reasons' }))).toBe('none')
    expect(questionOf(signingRules({ arrival: 'reasons', reasons: [{ name: 'A', needsLook: false }] }))).toBe('reasons')
  })
})

describe('a list of reasons', () => {
  it('says of each whether it needs a look, and names each once', () => {
    expect(reasonList.safeParse([{ name: ' Box dented ', needsLook: true }]).data).toEqual([{ name: 'Box dented', needsLook: true }])
    expect(reasonList.safeParse([{ name: 'Box dented' }]).success).toBe(false)
    expect(reasonList.safeParse(['Box dented']).success).toBe(false)
    expect(reasonList.safeParse([{ name: 'Late', needsLook: true }, { name: 'late', needsLook: false }]).success).toBe(false)
  })

  it('reads a kept list leniently: one malformed reason is left out, not the rest', () => {
    expect(keptReasons.parse([{ name: 'Late', needsLook: true }, 'Old', { name: '' }])).toEqual([{ name: 'Late', needsLook: true }])
  })
})

describe('checking the items', () => {
  const lines = [{ id: 'a', quantity: 2000 }, { id: 'b', quantity: 1000 }]

  it('needs each line ticked or said how it came, where the business asks why', () => {
    expect(checkDone(lines, new Set(['a']), {}, true)).toBe(false)
    expect(checkDone(lines, new Set(['a']), { b: { problem: 'damaged', delivered: 0, reason: '' } }, true)).toBe(true)
  })

  it('keeps a line left unticked as not ticked where the business does not ask why', () => {
    expect(checkDone(lines, new Set(['a']), {}, false)).toBe(true)
    expect(lineProblems(lines, new Set(['a']), {}, false)).toEqual([{ invoiceItemId: 'b', problem: 'unticked', deliveredQuantity: 0, reason: '' }])
  })
})
