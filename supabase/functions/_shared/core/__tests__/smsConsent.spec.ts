import { describe, expect, it } from 'vitest'

import { consentWording } from '../smsConsent.ts'
import { usPhone } from '../phone.ts'

describe('a US mobile number', () => {
  it('reads it however it is typed', () => {
    for (const typed of ['(786) 555-0142', '786-555-0142', '786.555.0142', '7865550142', '+1 786 555 0142', '1-786-555-0142']) {
      expect(usPhone(typed)).toBe('+17865550142')
    }
  })

  it('refuses what is not a US number', () => {
    for (const typed of ['555-0142', '+44 20 7946 0958', '086 555 0142', 'abc', '', '786555014299']) {
      expect(usPhone(typed)).toBeUndefined()
    }
  })
})

describe('the words beside each box', () => {
  it('name the business, the kind, and what carriers require', () => {
    const orders = consentWording('orders', 'en', 'LAMO Distributor')
    expect(orders).toContain('LAMO Distributor')
    for (const required of ['Msg & data rates may apply', 'Consent is not a condition of purchase', 'Reply HELP', 'STOP']) expect(orders).toContain(required)
    expect(consentWording('marketing', 'en', 'LAMO Distributor')).toContain('news and offers')
  })

  it('come in Spanish too', () => {
    expect(consentWording('orders', 'es', 'LAMO Distributor')).toContain('Aceptar no es condición de compra')
    expect(consentWording('marketing', 'es', 'LAMO Distributor')).toContain('novedades y ofertas')
  })
})
