import { describe, expect, it } from 'vitest'

import { RefusedError } from '@core/orderInput'
import { isNotAllowed } from '../notAllowed'

describe('a refusal for lack of permission', () => {
  it('is told apart from every other failure', () => {
    expect(isNotAllowed(new RefusedError('not_allowed'))).toBe(true)
    expect(isNotAllowed(new RefusedError('invalid'))).toBe(false)
    expect(isNotAllowed(new Error('not_allowed'))).toBe(false)
    expect(isNotAllowed(undefined)).toBe(false)
  })
})
