// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { type EffectScope, effectScope } from 'vue'

import { useFormMessages } from '../formMessages'

let scope: EffectScope | undefined
afterEach(() => {
  scope?.stop()
  document.body.innerHTML = ''
})

function field(html: string) {
  document.body.innerHTML = `<form>${html}</form>`
  scope = effectScope()
  scope.run(() => useFormMessages({ fillIn: () => 'Complete este campo.', badEmail: () => 'Ese correo está incompleto.' }))
  return document.querySelector('input') as HTMLInputElement
}

describe("the browser's bubble on a form", () => {
  it("says an empty field in the page's language", () => {
    const input = field('<input required />')
    input.checkValidity()
    expect(input.validationMessage).toBe('Complete este campo.')
  })

  it('says an email that is not one, and lets the browser check afresh once typed again', () => {
    const input = field('<input type="email" />')
    input.value = 'ana'
    input.checkValidity()
    expect(input.validationMessage).toBe('Ese correo está incompleto.')
    input.value = 'ana@example.com'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(input.checkValidity()).toBe(true)
  })
})
