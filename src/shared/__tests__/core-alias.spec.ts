import { describe, expect, it } from 'vitest'

import { lineAmount, parseMoney, parseQuantity } from '@core/money'

// The browser reaches the shared rules through the `@core` alias; Edge Functions
// reach the same files by relative path. Both must resolve to one implementation.
describe('shared rules from the browser side', () => {
  it('prices a line with the same rule the server uses', () => {
    expect(lineAmount(parseMoney('39.98'), parseQuantity('2'))).toBe(7996)
  })
})
