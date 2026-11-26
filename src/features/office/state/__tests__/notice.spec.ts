import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UNDO_MS } from '@core/orderStatus'

import { useNoticeStore } from '../notice'

const one = { kind: 'confirmed' as const, references: ['1042'], label: 'Main kitchen · Tomorrow' }

describe('the notice after Invoice', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers({ now: new Date('2026-11-25T15:00:00Z') })
  })
  afterEach(() => vi.useRealTimers())

  it('is the same one on every screen, and stays until it is closed', () => {
    useNoticeStore().show(one)
    expect(useNoticeStore().current).toMatchObject(one)
    useNoticeStore().dismiss()
    expect(useNoticeStore().current).toBeUndefined()
  })

  it('is new each time, so a second one restarts its time', () => {
    const notice = useNoticeStore()
    notice.show(one)
    const first = notice.current?.id
    notice.show(one)
    expect(notice.current?.id).not.toBe(first)
  })

  it('can undo the latest only, closed or not, for as long as the rule allows', () => {
    const notice = useNoticeStore()
    notice.show(one)
    notice.show({ kind: 'confirmed', references: ['1050', '1046'], label: '2 orders' })
    notice.dismiss()
    vi.advanceTimersByTime(UNDO_MS - 1)
    expect(notice.undoable()).toMatchObject({ references: ['1050', '1046'], label: '2 orders' })
    vi.advanceTimersByTime(1)
    expect(notice.undoable()).toBeUndefined()
  })

  it('has nothing to undo once any of it was taken back', () => {
    const notice = useNoticeStore()
    notice.show({ kind: 'confirmed', references: ['1050', '1046'], label: '2 orders' })
    notice.show({ kind: 'undone', references: ['1046'], label: 'Kitchen' })
    expect(notice.undoable()).toBeUndefined()
  })

  it('keeps the latest to undo through a failure, a new day, and taking back another', () => {
    const notice = useNoticeStore()
    notice.show(one)
    notice.show({ kind: 'failed', references: ['1047'], label: 'Pediatric wing' })
    notice.show({ kind: 'moved', references: ['1048'], label: 'Staff cafeteria' })
    notice.show({ kind: 'undone', references: ['1041'], label: 'An earlier one' })
    expect(notice.undoable()?.references).toEqual(['1042'])
  })

  it('follows the order\'s own wait, and offers nothing to undo when there is none', () => {
    const notice = useNoticeStore()
    notice.show({ ...one, until: new Date(Date.now() + 60_000).toISOString() })
    vi.advanceTimersByTime(59_999)
    expect(notice.undoable()?.references).toEqual(['1042'])
    vi.advanceTimersByTime(1)
    expect(notice.undoable()).toBeUndefined()
    notice.show({ ...one, until: new Date(Date.now()).toISOString() })
    expect(notice.undoable()).toBeUndefined()
  })
})
