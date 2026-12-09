import { describe, expect, it } from 'vitest'

import { smsText } from '../sms.ts'

describe('a notice as a text message', () => {
  it('names the business, says the notice, links to it and says how to stop', () => {
    expect(smsText({ business: 'LAMO Distributor', title: 'Order 1057 confirmed', link: 'https://portal.example.com/order/history?order=1057', language: 'en' })).toBe(
      'LAMO Distributor: Order 1057 confirmed\nhttps://portal.example.com/order/history?order=1057\nReply STOP to opt out',
    )
  })

  it('in Spanish', () => {
    expect(smsText({ business: 'LAMO Distributor', title: 'Pedido 1057 confirmado', language: 'es' })).toBe('LAMO Distributor: Pedido 1057 confirmado\nResponda STOP para no recibir más')
  })

  it('keeps to characters every phone sends cheaply where the meaning stays', () => {
    expect(smsText({ business: 'LAMO', title: 'Invoice 2041 · order 1057', language: 'en' })).toBe('LAMO: Invoice 2041 - order 1057\nReply STOP to opt out')
  })

  it('puts a title on one line', () => {
    expect(smsText({ business: 'LAMO', title: 'Order\n1057  changed', language: 'en' })).toBe('LAMO: Order 1057 changed\nReply STOP to opt out')
  })
})
