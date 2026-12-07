import { describe, expect, it } from 'vitest'

import { isSettled, offersUndo } from '../notice'

describe('the notice after a payment is recorded', () => {
  const now = Date.parse('2026-12-07T15:00:00Z')

  it('offers Undo for the usual time, then no longer', () => {
    expect(offersUndo({ kind: 'paid', until: '2026-12-07T15:02:00Z' }, now)).toBe(true)
    expect(offersUndo({ kind: 'paid', until: '2026-12-07T14:59:00Z' }, now)).toBe(false)
  })

  it('keeps Undo when undoing failed, and goes by itself once recorded or undone', () => {
    expect(offersUndo({ kind: 'paidUndoFailed' }, now)).toBe(true)
    expect(isSettled({ kind: 'paid' })).toBe(true)
    expect(isSettled({ kind: 'paidUndone' })).toBe(true)
    expect(isSettled({ kind: 'paidUndoFailed' })).toBe(false)
    expect(offersUndo({ kind: 'paidUndone' }, now)).toBe(false)
  })
})
