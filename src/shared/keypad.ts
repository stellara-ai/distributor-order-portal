/**
 * How the number pad edits a whole number: a quantity in a product row, or a
 * price in cents in the office's line editor, typed like a cash register (1, 2,
 * 5, 0 is $12.50). The first digit replaces what was there, because a typed
 * number is a new one.
 */

export const MAX_DIGITS = 4
/** Up to $99,999.99. */
export const MAX_PRICE_DIGITS = 7

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'back'

export interface KeypadState {
  digits: string
  /** True until the first key: the next digit replaces the number shown. */
  fresh: boolean
  value: number
  maxDigits: number
}

function stateOf(digits: string, fresh: boolean, maxDigits: number): KeypadState {
  const trimmed = digits.replace(/^0+/, '')
  return { digits: trimmed, fresh, value: trimmed === '' ? 0 : Number(trimmed), maxDigits }
}

export function openKeypad(value: number, maxDigits = MAX_DIGITS): KeypadState {
  return stateOf(String(value), true, maxDigits)
}

export function pressKey(state: KeypadState, key: string): KeypadState {
  if (key === 'back') return stateOf(state.fresh ? '' : state.digits.slice(0, -1), false, state.maxDigits)
  if (!/^\d$/.test(key)) return state
  const start = state.fresh ? '' : state.digits
  return stateOf(start.length >= state.maxDigits ? start : start + key, false, state.maxDigits)
}
