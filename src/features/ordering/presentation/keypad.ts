/**
 * How the number pad inside a product row edits a whole quantity. The first
 * digit replaces what was there, because a typed quantity is a new count.
 */

export const MAX_DIGITS = 4

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'back'

export interface KeypadState {
  digits: string
  /** True until the first key: the next digit replaces the quantity shown. */
  fresh: boolean
  value: number
}

function stateOf(digits: string, fresh: boolean): KeypadState {
  const trimmed = digits.replace(/^0+/, '')
  return { digits: trimmed, fresh, value: trimmed === '' ? 0 : Number(trimmed) }
}

export function openKeypad(quantity: number): KeypadState {
  return stateOf(String(quantity), true)
}

export function pressKey(state: KeypadState, key: string): KeypadState {
  if (key === 'back') return stateOf(state.fresh ? '' : state.digits.slice(0, -1), false)
  if (!/^\d$/.test(key)) return state
  const start = state.fresh ? '' : state.digits
  return start.length >= MAX_DIGITS ? stateOf(start, false) : stateOf(start + key, false)
}
