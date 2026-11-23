import { describe, expect, it } from 'vitest'

import { keypadAction, MAX_DIGITS, MAX_PRICE_DIGITS, openKeypad, pressKey } from '../keypad'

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

describe('the number pad entering a price, like a cash register', () => {
  function cents(start: number, keys: string) {
    let state = openKeypad(start, MAX_PRICE_DIGITS)
    for (const key of keys) state = pressKey(state, key === '<' ? 'back' : key)
    return state.value
  }

  it('fills from the right, so the digits typed are cents', () => {
    expect(cents(0, '1')).toBe(1)
    expect(cents(0, '1250')).toBe(1250)
  })

  it('takes back the last digit typed', () => {
    expect(cents(0, '1250<')).toBe(125)
  })

  it(`stops at ${MAX_PRICE_DIGITS} digits`, () => {
    expect(cents(0, '1234567890')).toBe(1_234_567)
  })

  it('replaces a price shown with the first digit typed', () => {
    expect(cents(1250, '9')).toBe(9)
  })
})

describe('the keyboard, while the number pad is open', () => {
  const key = (name: string, held: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
    key: name,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...held,
  })

  it('types into the pad while focus is on it', () => {
    expect(keypadAction(key('7'), 'pad')).toEqual({ press: '7' })
    expect(keypadAction(key('Backspace'), 'pad')).toEqual({ press: 'back' })
    expect(keypadAction(key('Enter'), 'pad')).toBe('done')
    expect(keypadAction(key('Escape'), 'pad')).toBe('cancel')
  })

  it('leaves every key alone while focus is anywhere else, such as a note, the search or another dialog', () => {
    for (const name of ['2', 'Backspace', 'Enter', 'Escape']) expect(keypadAction(key(name), 'elsewhere')).toBeUndefined()
  })

  it('lets Enter press a button beside the pad, and still takes digits from there', () => {
    expect(keypadAction(key('Enter'), 'button')).toBeUndefined()
    expect(keypadAction(key('4'), 'button')).toEqual({ press: '4' })
    expect(keypadAction(key('Escape'), 'button')).toBe('cancel')
  })

  it('leaves keyboard shortcuts to the browser', () => {
    expect(keypadAction(key('1', { metaKey: true }), 'pad')).toBeUndefined()
    expect(keypadAction(key('1', { ctrlKey: true }), 'pad')).toBeUndefined()
    expect(keypadAction(key('1', { altKey: true }), 'pad')).toBeUndefined()
  })

  it('ignores keys that mean nothing to it', () => {
    expect(keypadAction(key('a'), 'pad')).toBeUndefined()
    expect(keypadAction(key('Tab'), 'pad')).toBeUndefined()
  })
})
