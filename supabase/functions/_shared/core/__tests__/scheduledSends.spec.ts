import { describe, expect, it } from 'vitest'

import { answerFits, decide, deliveryDayFor, nextStep, type SendSituation, sendKey } from '../scheduledSends.ts'

// Wednesday 2026-12-09 in Miami; the business delivers Monday to Friday, ordering closes at 6 PM the day before.
const situation: SendSituation = { days: [3], at: '09:00', timeZone: 'America/New_York', cutoff: '18:00', deliveryWeekdays: [1, 2, 3, 4, 5], allowed: true, skipped: false }
const at = (time: string, day = '2026-12-09') => new Date(`${day}T${time}:00-05:00`)

describe('a favorite that sends on its own', () => {
  it('waits for its day and the hour before its time', () => {
    expect(nextStep(situation, at('07:59'))).toEqual({ kind: 'none' })
    expect(nextStep(situation, at('09:30', '2026-12-10'))).toEqual({ kind: 'none' })
  })

  it('tells everyone an hour before, once, then is due at its time for the next delivery day', () => {
    expect(nextStep(situation, at('08:00'))).toEqual({ kind: 'heads_up', day: '2026-12-09', deliveryDate: '2026-12-10' })
    expect(nextStep({ ...situation, send: { status: 'heads_up', deliveryDate: '2026-12-10' } }, at('08:30'))).toEqual({ kind: 'none' })
    expect(nextStep({ ...situation, send: { status: 'heads_up', deliveryDate: '2026-12-10' } }, at('09:00'))).toEqual({ kind: 'due', day: '2026-12-09', deliveryDate: '2026-12-10' })
  })

  it('is due even when the clock missed the heads-up', () => {
    expect(nextStep(situation, at('10:15'))).toMatchObject({ kind: 'due' })
  })

  it('on a Friday asks for Monday', () => {
    expect(deliveryDayFor('2026-12-11', [1, 2, 3, 4, 5])).toBe('2026-12-14')
  })

  it('stops without asking: set aside for today, no delivery day, past the cutoff', () => {
    expect(nextStep({ ...situation, skipped: true }, at('09:00'))).toMatchObject({ kind: 'not_sent', reason: 'not_today' })
    expect(nextStep({ ...situation, deliveryWeekdays: [] }, at('09:00'))).toMatchObject({ kind: 'not_sent', reason: 'no_delivery_day', deliveryDate: null })
    expect(nextStep(situation, at('18:30'))).toMatchObject({ kind: 'not_sent', reason: 'cutoff_passed' })
  })

  it('records a send already told of as not sent once it is turned off; says nothing otherwise', () => {
    expect(nextStep({ ...situation, allowed: false }, at('09:00'))).toEqual({ kind: 'none' })
    expect(nextStep({ ...situation, allowed: false, send: { status: 'heads_up', deliveryDate: '2026-12-10' } }, at('09:00'))).toMatchObject({ kind: 'not_sent', reason: 'turned_off' })
  })

  it('waits on a held send until the cutoff, then makes it obsolete', () => {
    const held = { ...situation, send: { status: 'held' as const, deliveryDate: '2026-12-10' } }
    expect(nextStep(held, at('17:59'))).toEqual({ kind: 'none' })
    expect(nextStep(held, at('18:00'))).toEqual({ kind: 'obsolete', day: '2026-12-09' })
  })

  it('does nothing more once sent or not sent', () => {
    expect(nextStep({ ...situation, send: { status: 'sent', deliveryDate: '2026-12-10' } }, at('12:00'))).toEqual({ kind: 'none' })
    expect(nextStep({ ...situation, send: { status: 'not_sent', deliveryDate: '2026-12-10' } }, at('12:00'))).toEqual({ kind: 'none' })
  })

  it('holds when the location already ordered for that day, or a product is gone', () => {
    expect(decide({ existing: '1042', gone: 0 })).toEqual({ send: false, reason: 'already_ordered' })
    expect(decide({ gone: 2 })).toEqual({ send: false, reason: 'product_gone' })
    expect(decide({ gone: 0 })).toEqual({ send: true })
  })

  it('keeps one send key a day, so a retry makes one order', async () => {
    const key = await sendKey('f1', '2026-12-09')
    expect(key).toBe(await sendKey('f1', '2026-12-09'))
    expect(key).not.toBe(await sendKey('f1', '2026-12-10'))
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('takes only the answers that fit', () => {
    expect(answerFits('held', 'send')).toBe(true)
    expect(answerFits('held', 'stop')).toBe(false)
    expect(answerFits('heads_up', 'stop')).toBe(true)
    expect(answerFits('sent', 'dont_send')).toBe(false)
    expect(answerFits('sent', 'stop_schedule')).toBe(true)
  })
})
