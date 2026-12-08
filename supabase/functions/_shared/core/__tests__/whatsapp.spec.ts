import { describe, expect, it } from 'vitest'

import { driverEvents, officeEvents, type TruckLine } from '../notifications.ts'
import { itemsLine, oneLine, WHATSAPP_LIMIT, whatsappMessageOf, whatsappReady, whatsappReadyFor } from '../whatsapp.ts'

const line = (quantity: number, name: string, unit = 'Case'): TruckLine => ({ productId: name, quantity, name: { en: name, es: `${name} es` }, unit: { en: unit, es: 'Caja' } })
const facts = { business: 'Fresh Co', reference: '1052', location: 'Sample Kitchen', date: '2026-12-09', lines: [line(6000, 'Roma tomatoes'), line(2000, 'Yellow onions', 'Sack'), line(500, 'Cilantro')], note: 'Back door' }
const link = 'https://portal.example.com/drive/stops/loc-1?day=2026-12-09'

describe('a WhatsApp notice', () => {
  it('puts every item on one line, with the note last', () => {
    expect(itemsLine(facts.lines, facts.note, 'en')).toBe('6 Case Roma tomatoes · 2 Sack Yellow onions · 0.5 Case Cilantro · Note: Back door')
    expect(itemsLine([line(0, 'Gone'), line(3000, 'Kale')], undefined, 'es')).toBe('3 Caja Kale es')
  })

  it('never puts a line break, a tab or more than four spaces in a row in a blank', () => {
    expect(oneLine(' a\nb\r\nc\td      e ')).toBe('a b c d    e')
    const result = whatsappMessageOf('driver_order_new', 'en', { ...facts, location: 'Line\nbreak', note: 'Ring\n\nthe bell' }, link)
    if (!('message' in result)) throw new Error('expected a message')
    for (const param of result.message.params) expect(param).not.toMatch(/[\n\t]| {5}/)
  })

  it('fills the new order template, with the button leading to the driver’s stop', () => {
    const result = whatsappMessageOf('driver_order_new', 'en', facts, link)
    expect(result).toEqual({
      message: {
        template: 'driver_order_new',
        language: 'en',
        params: ['1052', 'Sample Kitchen', 'Wed, Dec 9', '6 Case Roma tomatoes · 2 Sack Yellow onions · 0.5 Case Cilantro · Note: Back door', 'drive/stops/loc-1?day=2026-12-09'],
        text: 'New order 1052 - Sample Kitchen - delivery Wed, Dec 9\n\nItems: 6 Case Roma tomatoes · 2 Sack Yellow onions · 0.5 Case Cilantro · Note: Back door\n\nTap Open order below to see it in the app.',
      },
    })
  })

  it('goes in English to a Spanish reader until the Spanish template is approved', () => {
    const result = whatsappMessageOf('driver_order_new', 'es', facts, link)
    expect('message' in result && result.message.language).toBe('en')
  })

  it('is not sent for an order too long for one message', () => {
    const many = Array.from({ length: 60 }, (_, index) => line(index + 1, `Product with a long name ${index}`))
    expect(itemsLine(many, undefined, 'en').length).toBeGreaterThan(WHATSAPP_LIMIT)
    expect(whatsappMessageOf('driver_order_new', 'en', { ...facts, lines: many }, link)).toEqual({ tooLong: true })
  })

  it('is not sent for an event with no approved template', () => {
    expect(whatsappMessageOf('order_new', 'en', facts, link)).toEqual({ none: true })
    expect(whatsappReady('driver_order_new')).toBe(true)
    expect(whatsappReady('order_confirmed')).toBe(false)
  })

  it('is offered for a step only to those whose notice of it has a template', () => {
    expect(whatsappReadyFor('ordered', driverEvents)).toBe(true)
    expect(whatsappReadyFor('ordered', officeEvents)).toBe(false)
    expect(whatsappReadyFor('canceled', driverEvents)).toBe(false)
  })
})
