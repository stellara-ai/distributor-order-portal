import { describe, expect, it } from 'vitest'

import { allEvents, isAccountEvent, truckChanges } from '../notifications.ts'
import { emailWordsFor, sayChanges, sayDate, wordsFor } from '../notificationWords.ts'

const moneyEvents = new Set<string>(['customer_payment', 'customer_payment_taken_off', 'customer_credit', 'payment_recorded', 'payment_reversed', 'credit_changed', 'credit_voided', 'customer_credit_voided', 'payment_overdue', 'payment_still_overdue', 'customer_payment_overdue', 'customer_payment_still_overdue'])
const facts = { business: 'Fresh Co', reference: '1035', location: 'Main Kitchen', date: '2026-11-28', invoice: '33', favorite: 'Weekend' }

describe('what a notification says', () => {
  it('says each event in English and Spanish, with every placeholder filled', () => {
    for (const event of allEvents.filter((event) => !isAccountEvent(event))) {
      for (const language of ['en', 'es'] as const) {
        const { title, body } = wordsFor(event, 'email', language, facts)
        expect(`${title} ${body}`).not.toMatch(/[{}]/)
        // A reminder and a ready favorite have no order behind them: they name the location.
        // Money is told by its invoice; the body names the order.
        const named = event === 'order_reminder' ? 'Main Kitchen' : event.startsWith('favorite_') ? 'Weekend' : moneyEvents.has(event) ? '33' : '1035'
        expect(title).toContain(named)
        expect(moneyEvents.has(event) ? body.includes('1035') : true).toBe(true)
      }
    }
  })

  it('says the team’s and the account’s in both languages, about whom or what, with no order', () => {
    const about = { ...facts, person: 'Ana', role: { en: 'Billing', es: 'Facturación' }, key: { en: 'Votel API key', es: 'clave API de Votel' } }
    for (const event of allEvents.filter(isAccountEvent)) {
      for (const language of ['en', 'es'] as const) {
        const said = wordsFor(event, 'email', language, about)
        expect(`${said.title} ${said.body}`).not.toMatch(/[{}]|1035/)
        expect(said.title.length).toBeGreaterThan(5)
      }
    }
    expect(wordsFor('person_role_changed', 'in_app', 'es', about).title).toBe('Ana ahora es Facturación')
  })

  it('says when a favorite sends on its own, and why one held', () => {
    const scheduled = { ...facts, time: '09:00', by: 'Ana' }
    expect(wordsFor('favorite_heads_up', 'in_app', 'en', scheduled).title).toBe('Weekend sends at 9:00 AM')
    expect(wordsFor('favorite_held', 'in_app', 'en', scheduled).body).toBe('We noticed Main Kitchen already has order 1035 for Sat, Nov 28, so Weekend was not sent. Send it too? We wait until ordering closes.')
    expect(wordsFor('favorite_held', 'in_app', 'es', { ...scheduled, variant: 'gone' }).body).toContain('ya no se venden')
    expect(wordsFor('favorite_auto_on', 'in_app', 'en', scheduled).body).toContain('Ana set Weekend')
  })

  it('names the invoice only when there is one', () => {
    expect(wordsFor('order_confirmed', 'email', 'en', facts).body).toBe('Fresh Co confirmed order 1035 for Sat, Nov 28. Invoice 33.')
    expect(wordsFor('order_confirmed', 'email', 'es', { ...facts, invoice: undefined }).body).toBe('Fresh Co confirmó el pedido 1035 para el sáb, 28 de nov.')
  })

  it('tells the customer their invoice was replaced or revised, and why', () => {
    const replaced = wordsFor('invoice_corrected', 'email', 'en', { ...facts, invoice: '57', replaces: '56', reason: 'Wrong price', variant: 'replaced' })
    expect(replaced).toEqual({ title: 'Invoice 56 replaced by 57 · order 1035', body: 'Fresh Co voided invoice 56 for order 1035 and issued invoice 57 in its place. Reason: Wrong price' })
    expect(wordsFor('invoice_corrected', 'in_app', 'es', { ...facts, invoice: '56', variant: 'revised' }).title).toBe('Factura 56 revisada · pedido 1035')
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
      { productId: 'a', quantity: 3000, name: { en: 'Roma tomatoes', es: 'Tomates roma' }, unit: { en: 'Case', es: 'Caja' } },
      { productId: 'b', quantity: 0, name: { en: 'Lemons', es: 'Limones' }, unit: { en: 'Case', es: 'Caja' } },
      { productId: 'c', quantity: 2000, name: { en: 'Yellow onions', es: 'Cebollas amarillas' }, unit: { en: 'Sack', es: 'Saco' } },
    ]
    const driving = { ...facts, invoice: undefined, lines, note: 'Back door' }
    expect(wordsFor('driver_order_new', 'in_app', 'en', driving)).toEqual({
      title: 'New order 1035 · Main Kitchen · Sat, Nov 28',
      body: 'Main Kitchen, Sat, Nov 28:\n3 Case · Roma tomatoes\n2 Sack · Yellow onions\nNote: Back door',
    })
    expect(wordsFor('driver_order_changed', 'email', 'es', { ...driving, note: undefined }).body).toBe('Main Kitchen, sáb, 28 de nov.\nAhora:\n3 Caja · Tomates roma\n2 Saco · Cebollas amarillas')
    expect(wordsFor('driver_delivery_moved', 'in_app', 'en', { ...facts, previousDate: '2026-11-27' }).body).toBe('Order 1035 for Main Kitchen moved from Fri, Nov 27 to Sat, Nov 28.')
  })

  it('says a day as its reader does', () => {
    expect(sayDate('2026-11-28', 'en')).toBe('Sat, Nov 28')
    expect(sayDate('2026-11-28', 'es')).toBe('sáb, 28 de nov')
  })
})

describe('telling a driver what changed', () => {
  const tomatoes = { productId: 'a', quantity: 5000, name: { en: 'Roma tomatoes', es: 'Tomates roma' }, unit: { en: 'Case', es: 'Caja' } }
  const romaine = { productId: 'b', quantity: 2500, name: { en: 'Romaine hearts', es: 'Corazones de lechuga' }, unit: { en: 'Case', es: 'Caja' } }
  const eggs = { name: { en: 'Large eggs', es: 'Huevos grandes' }, unit: { en: 'Case', es: 'Caja' } }

  it('lists a quantity changed, a line added and one taken off, then the whole truck', () => {
    const changes = truckChanges('a:3000|c:1000', [tomatoes, romaine], (key) => (key === 'c' ? eggs : undefined))
    const words = wordsFor('driver_order_changed', 'push', 'en', { business: 'Fresh Co', reference: '1052', location: 'Main Kitchen', date: '2026-12-03', lines: [tomatoes, romaine], changes })
    expect(words).toEqual({
      title: 'Order 1052 changed · Main Kitchen',
      body: 'Main Kitchen, Thu, Dec 3.\nChanged:\nRoma tomatoes: 3 → 5\n+ 2.5 Case · Romaine hearts\n− Large eggs\nNow:\n5 Case · Roma tomatoes\n2.5 Case · Romaine hearts',
    })
  })

  it('in Spanish too, and says nothing of changes it cannot know', () => {
    const changes = truckChanges('a:3000', [tomatoes], () => undefined)
    expect(sayChanges(changes, 'es')).toBe('Tomates roma: 3 → 5')
    expect(wordsFor('driver_order_changed', 'push', 'es', { business: 'Fresh Co', reference: '1052', location: 'Main Kitchen', date: '2026-12-03', lines: [tomatoes] }).body).toBe('Main Kitchen, jue, 3 de dic.\nAhora:\n5 Caja · Tomates roma')
  })

  it('names a line with no product by its own name when it is taken off', () => {
    expect(truckChanges('Special bread:2000', [], () => undefined)).toEqual([{ name: { en: 'Special bread', es: 'Special bread' }, unit: { en: '', es: '' }, from: 2000, to: 0 }])
  })
})

describe('the footer of an email', () => {
  it('sends someone with an account to the app’s settings', () => {
    expect(emailWordsFor('en').why).toBe('Change what you are told about in the app’s settings.')
  })

  it('tells someone with no account to reply or contact the business, in their language', () => {
    expect(emailWordsFor('en', { business: 'Sample Distributor' }).why).toBe('To stop these emails, reply or contact Sample Distributor.')
    expect(emailWordsFor('es', { business: 'Sample Distributor' }).why).toBe('Para dejar de recibir estos correos, responda o contacte a Sample Distributor.')
    expect(emailWordsFor('es', { business: 'Sample Distributor' }).open).toBe('Abrir el pedido')
  })
})
