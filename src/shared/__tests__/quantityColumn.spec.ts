import { describe, expect, it } from 'vitest'

import { quantityColumn } from '../quantityColumn'

describe('the width of a quantity column', () => {
  it('keeps its usual width for short quantities, and with none', () => {
    expect(quantityColumn(['2', '24'], 3)).toBe('3rem')
    expect(quantityColumn([], 3)).toBe('3rem')
  })

  it('grows to the longest quantity', () => {
    expect(quantityColumn(['2', '9,999'], 3)).toBe('3.5rem')
  })
})
