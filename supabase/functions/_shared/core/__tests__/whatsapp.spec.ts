import { describe, expect, it } from 'vitest'

import { driverEvents, officeEvents, type TruckLine } from '../notifications.ts'
import { changesLine, itemsLine, oneLine, templateNames, WHATSAPP_LIMIT, whatsappMessageOf, whatsappReady, whatsappReadyFor } from '../whatsapp.ts'

const line = (quantity: number, name: string, unit = 'Case'): TruckLine => ({ productId: name, quantity, name: { en: name, es: `${name} es` }, unit: { en: unit, es: 'Caja' } })
const facts = { business: 'Fresh Co', reference: '1052', location: 'Sample Kitchen', date: '2026-12-09', lines: [line(6000, 'Roma tomatoes'), line(2000, 'Yellow onions', 'Sack'), line(500, 'Cilantro')], note: 'Back door' }
const link = 'https://portal.example.com/drive?day=2026-12-09'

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
        params: ['1052', 'Sample Kitchen', 'Wed, Dec 9', '6 Case Roma tomatoes · 2 Sack Yellow onions · 0.5 Case Cilantro · Note: Back door', 'drive?day=2026-12-09'],
        text: 'New order 1052 - Sample Kitchen - delivery Wed, Dec 9\n\nItems: 6 Case Roma tomatoes · 2 Sack Yellow onions · 0.5 Case Cilantro · Note: Back door\n\nTap See the load below to see it in the app.',
      },
    })
  })

  it('goes to a Spanish reader in Spanish', () => {
    const result = whatsappMessageOf('driver_order_new', 'es', facts, link)
    if (!('message' in result)) throw new Error('expected a message')
    expect(result.message.language).toBe('es')
    expect(result.message.text).toBe('Pedido nuevo 1052 - Sample Kitchen - entrega mié, 9 de dic\n\nProductos: 6 Caja Roma tomatoes es · 2 Caja Yellow onions es · 0.5 Caja Cilantro es · Nota: Back door\n\nToque Ver la carga abajo para verla en la app.')
  })

  it('tells the driver what changed and what goes on the truck now', () => {
    const changes = [{ name: { en: 'Roma tomatoes', es: 'Tomates' }, unit: { en: 'Case', es: 'Caja' }, from: 3000, to: 6000 }, { name: { en: 'Kale', es: 'Col' }, unit: { en: 'Case', es: 'Caja' }, from: 1000, to: 0 }]
    const result = whatsappMessageOf('driver_order_changed', 'en', { ...facts, changes }, link)
    if (!('message' in result)) throw new Error('expected a message')
    expect(result.message.params).toEqual(['1052', 'Sample Kitchen', 'Wed, Dec 9', 'Roma tomatoes: 3 → 6 · − Kale', '6 Case Roma tomatoes · 2 Sack Yellow onions · 0.5 Case Cilantro · Note: Back door', 'drive?day=2026-12-09'])
  })

  it('never leaves a blank empty: what changed, when not known, says to see the app', () => {
    expect(changesLine(undefined, 'en')).toBe('see the app')
    expect(changesLine([], 'es')).toBe('vea la app')
  })

  it('tells the driver the day an order moved from and to', () => {
    const result = whatsappMessageOf('driver_delivery_moved', 'es', { ...facts, date: '2026-12-10', previousDate: '2026-12-09' }, 'https://portal.example.com/drive?day=2026-12-10')
    if (!('message' in result)) throw new Error('expected a message')
    expect(result.message.text).toBe('El pedido 1052 de Sample Kitchen pasó del mié, 9 de dic al jue, 10 de dic.\n\nToque Ver la carga abajo para verla en la app.')
    expect(result.message.params.at(-1)).toBe('drive?day=2026-12-10')
  })

  it('tells a customer the business canceled their order, with the button to it', () => {
    const result = whatsappMessageOf('order_canceled_by_office', 'en', facts, 'https://portal.example.com/order/history?order=1052')
    expect(result).toEqual({
      message: {
        template: 'order_canceled_by_office',
        language: 'en',
        params: ['1052', 'Wed, Dec 9', 'Fresh Co', 'order/history?order=1052'],
        text: 'Your order 1052 for Wed, Dec 9 was canceled by Fresh Co.\n\nTap See the order below to open it in the app.',
      },
    })
  })

  it('tells the driver an order is not marked delivered', () => {
    const result = whatsappMessageOf('driver_delivery_late', 'en', facts, link)
    expect(result).toEqual({
      message: {
        template: 'driver_delivery_late',
        language: 'en',
        params: ['1052', 'Sample Kitchen', 'Wed, Dec 9', 'drive?day=2026-12-09'],
        text: 'Order 1052 for Sample Kitchen on Wed, Dec 9 is not marked delivered.\n\nTap See the load below to see it in the app.',
      },
    })
  })

  it('answers a customer’s cancel request with the template for what was decided', () => {
    const orderLink = 'https://portal.example.com/order/history?order=1052'
    const canceled = whatsappMessageOf('cancel_answered', 'es', facts, orderLink)
    expect(canceled).toEqual({
      message: {
        template: 'cancel_answered',
        language: 'es',
        params: ['1052', 'mié, 9 de dic', 'order/history?order=1052'],
        text: 'Su pedido 1052 para el mié, 9 de dic se canceló, como pidió.\n\nToque Ver el pedido abajo para abrirlo en la app.',
      },
    })
    const kept = whatsappMessageOf('cancel_answered', 'en', { ...facts, variant: 'kept' }, orderLink)
    expect(kept).toEqual({
      message: {
        template: 'cancel_answered_kept',
        language: 'en',
        params: ['1052', 'Wed, Dec 9', 'order/history?order=1052'],
        text: 'Your order 1052 could not be canceled. It still arrives Wed, Dec 9.\n\nTap See the order below to open it in the app.',
      },
    })
  })

  it('uses the event’s own template for a variant that has none', () => {
    const result = whatsappMessageOf('cancel_answered', 'en', { ...facts, variant: 'others' }, undefined)
    if (!('message' in result)) throw new Error('expected a message')
    expect(result.message.template).toBe('cancel_answered')
  })

  it('tells a customer the business changed their order, and who', () => {
    const result = whatsappMessageOf('order_changed_by_office', 'en', facts, 'https://portal.example.com/order/history?order=1052')
    if (!('message' in result)) throw new Error('expected a message')
    expect(result.message.params).toEqual(['1052', 'Wed, Dec 9', 'Fresh Co', 'order/history?order=1052'])
    expect(result.message.text).toBe('Your order 1052 for Wed, Dec 9 was changed by Fresh Co. Open it to see what changed.\n\nTap See the order below to open it in the app.')
  })

  it('tells a customer the day their order now arrives', () => {
    const result = whatsappMessageOf('delivery_moved', 'es', { ...facts, date: '2026-12-10', previousDate: '2026-12-09' }, 'https://portal.example.com/order/history?order=1052')
    if (!('message' in result)) throw new Error('expected a message')
    expect(result.message.template).toBe('delivery_moved')
    expect(result.message.params).toEqual(['1052', 'Fresh Co', 'jue, 10 de dic', 'order/history?order=1052'])
    expect(result.message.text).toBe('Su pedido 1052 de Fresh Co ahora llega el jue, 10 de dic.\n\nToque Ver el pedido abajo para abrirlo en la app.')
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
    expect(whatsappReady('order_delivered')).toBe(false)
    for (const event of ['driver_delivery_late', 'cancel_answered', 'order_changed_by_office', 'delivery_moved'] as const) expect(whatsappReady(event)).toBe(true)
  })

  it('is offered for a step only to those whose notice of it has a template', () => {
    expect(whatsappReadyFor('ordered', driverEvents)).toBe(true)
    expect(whatsappReadyFor('ordered', officeEvents)).toBe(false)
    expect(whatsappReadyFor('canceled', driverEvents)).toBe(true)
    expect(whatsappReadyFor('invoiced', officeEvents)).toBe(false)
  })
})

describe('the register of WhatsApp templates', () => {
  it('lists every template the app sends as Approved', async () => {
    const { readFileSync } = await import('node:fs')
    const register = readFileSync(new URL('../../../../../docs/votel/whatsapp-templates.md', import.meta.url), 'utf8')
    const unlisted = templateNames().filter((name) => !new RegExp(`\\| \`${name}\` \\|[^\\n]*\\| Approved \\|`).test(register))
    expect(unlisted).toEqual([])
  })
})
