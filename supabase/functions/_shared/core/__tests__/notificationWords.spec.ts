import { describe, expect, it } from 'vitest'

import { allEvents } from '../notifications.ts'
import { sayDate, wordsFor } from '../notificationWords.ts'

const facts = { business: 'Fresh Co', reference: '1035', location: 'Main Kitchen', date: '2026-11-28', invoice: '33' }

describe('what a notification says', () => {
  it('says each event in English and Spanish, with every placeholder filled', () => {
    for (const event of allEvents) {
      for (const language of ['en', 'es'] as const) {
        const { title, body } = wordsFor(event, 'email', language, facts)
        expect(`${title} ${body}`).not.toMatch(/[{}]/)
        expect(title).toContain('1035')
      }
    }
  })

  it('names the invoice only when there is one', () => {
    expect(wordsFor('order_confirmed', 'email', 'en', facts).body).toBe('Fresh Co confirmed order 1035 for Sat, Nov 28. Invoice 33.')
    expect(wordsFor('order_confirmed', 'email', 'es', { ...facts, invoice: undefined }).body).toBe('Fresh Co confirmó el pedido 1035 para el sáb, 28 de nov.')
  })

  it('says how a cancel request was answered', () => {
    expect(wordsFor('cancel_answered', 'in_app', 'en', { ...facts, variant: 'canceled' }).title).toBe('Order 1035 canceled')
    expect(wordsFor('cancel_answered', 'in_app', 'en', { ...facts, variant: 'kept' }).title).toBe('Order 1035 not canceled')
    expect(wordsFor('delivery_signed', 'in_app', 'es', { ...facts, variant: 'exceptions' }).title).toBe('Pedido 1035 firmado con problemas')
  })

  it('uses the business’s own words for that channel and language, with the same placeholders', () => {
    const templates = [{ event: 'order_new' as const, channel: 'email' as const, language: 'en' as const, subject: null, body: 'Order {reference}, {location}, {date}' }]
    expect(wordsFor('order_new', 'email', 'en', facts, templates)).toEqual({ title: 'New order 1035', body: 'Order 1035, Main Kitchen, Sat, Nov 28' })
    expect(wordsFor('order_new', 'in_app', 'en', facts, templates).body).toBe('Main Kitchen sent order 1035 for Sat, Nov 28.')
  })

  it('gives a driver the order’s lines in their language, its note, and never a price', () => {
    const lines = [
      { productId: 'a', quantity: 3, name: { en: 'Roma tomatoes', es: 'Tomates roma' }, unit: { en: 'Case', es: 'Caja' } },
      { productId: 'b', quantity: 0, name: { en: 'Lemons', es: 'Limones' }, unit: { en: 'Case', es: 'Caja' } },
      { productId: 'c', quantity: 2, name: { en: 'Yellow onions', es: 'Cebollas amarillas' }, unit: { en: 'Sack', es: 'Saco' } },
    ]
    const driving = { ...facts, invoice: undefined, lines, note: 'Back door' }
    expect(wordsFor('driver_order_new', 'in_app', 'en', driving)).toEqual({
      title: 'New order 1035 for Sat, Nov 28',
      body: 'Main Kitchen, Sat, Nov 28:\n3 Case · Roma tomatoes\n2 Sack · Yellow onions\nNote: Back door',
    })
    expect(wordsFor('driver_order_changed', 'email', 'es', { ...driving, note: undefined }).body).toBe('Main Kitchen, sáb, 28 de nov. Ahora:\n3 Caja · Tomates roma\n2 Saco · Cebollas amarillas')
    expect(wordsFor('driver_delivery_moved', 'in_app', 'en', { ...facts, previousDate: '2026-11-27' }).body).toBe('Order 1035 for Main Kitchen moved from Fri, Nov 27 to Sat, Nov 28.')
  })

  it('says a day as its reader does', () => {
    expect(sayDate('2026-11-28', 'en')).toBe('Sat, Nov 28')
    expect(sayDate('2026-11-28', 'es')).toBe('sáb, 28 de nov')
  })
})
