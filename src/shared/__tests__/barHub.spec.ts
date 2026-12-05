import { describe, expect, it } from 'vitest'

import { hubOrder } from '../barHub'

const tool = (key: string, priority: number, final = false) => ({ key, priority, final })
const keys = (tools: { key: string }[]) => tools.map((item) => item.key)

describe('the tools in the Actions sheet', () => {
  it('come by priority', () => {
    expect(keys(hubOrder([tool('c', 3), tool('a', 1), tool('b', 2)]).open)).toEqual(['a', 'b', 'c'])
  })

  it('keep what cannot be undone apart, after the rest', () => {
    const order = hubOrder([tool('void', 6, true), tool('print', 4), tool('unsigned', 5)])
    expect([keys(order.open), keys(order.final)]).toEqual([['print', 'unsigned'], ['void']])
  })

  it('may hold nothing', () => {
    expect(hubOrder([])).toEqual({ open: [], final: [] })
  })
})
