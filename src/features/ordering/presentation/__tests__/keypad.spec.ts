import { describe, expect, it } from 'vitest'

import { MAX_DIGITS, openKeypad, pressKey } from '../keypad'

function type(start: number, keys: string) {
  let state = openKeypad(start)
  for (const key of keys) state = pressKey(state, key === '<' ? 'back' : key)
  return state.value
}

describe('the number pad in a product row', () => {
  it('replaces the current quantity with the first digit typed', () => {
    expect(type(3, '35')).toBe(35)
  })

  it('keeps the current quantity until a key is pressed', () => {
    expect(openKeypad(12).value).toBe(12)
  })

  it('deletes the last digit typed', () => {
    expect(type(0, '120<')).toBe(12)
  })

  it('clears the quantity when delete is the first key', () => {
    expect(type(35, '<')).toBe(0)
  })

  it('ignores leading zeros', () => {
    expect(type(0, '007')).toBe(7)
  })

  it(`stops at ${MAX_DIGITS} digits`, () => {
    expect(type(0, '123456')).toBe(1234)
  })
})
