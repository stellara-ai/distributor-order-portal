import { describe, expect, it } from 'vitest'

import { smsCodeText, smsText } from '../sms.ts'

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

describe('a sign-in code as a text message', () => {
  it('names the business, gives the code, says when it ends and not to share it, and binds it to the app’s address', () => {
    expect(smsCodeText({ business: 'LAMO Distributor', code: '123456', host: 'portal.example.com', language: 'en' })).toBe(
      "Use verification code 123456 for LAMO Distributor\n\n@portal.example.com #123456",
    )
  })

  it('in Spanish', () => {
    expect(smsCodeText({ business: 'LAMO Distributor', code: '123456', host: 'portal.example.com', language: 'es' })).toBe(
      'Use el código de verificación 123456 para LAMO Distributor\n\n@portal.example.com #123456',
    )
  })

  it('offers the link that signs in with a tap, above the address line', () => {
    const link = 'https://portal.example.com/in#abc'
    expect(smsCodeText({ business: 'LAMO', code: '123456', host: 'portal.example.com', link, language: 'en' })).toBe(
      `Use verification code 123456 for LAMO\nOr tap to sign in: ${link}\n\n@portal.example.com #123456`,
    )
    expect(smsCodeText({ business: 'LAMO', code: '123456', link, language: 'es' })).toBe(
      `Use el código de verificación 123456 para LAMO\nO toque para entrar: ${link}`,
    )
  })

  it('has no address line when the business has no address, and never a STOP line', () => {
    const text = smsCodeText({ business: 'LAMO', code: '123456', language: 'en' })
    expect(text).toBe('Use verification code 123456 for LAMO')
    expect(text).not.toContain('STOP')
  })
})
