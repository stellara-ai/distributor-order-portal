import { describe, expect, it } from 'vitest'

import { pastedNumbers } from '../useOpeningBalance'

describe('the invoice numbers pasted as still owed', () => {
  it('are split at spaces, commas, semicolons and new lines, each once', () => {
    expect(pastedNumbers(' 1001, 1002;1003\n1001\t1004 ')).toEqual(['1001', '1002', '1003', '1004'])
    expect(pastedNumbers('  \n ')).toEqual([])
  })
})
