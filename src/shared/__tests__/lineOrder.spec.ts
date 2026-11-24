import { describe, expect, it } from 'vitest'

import { withSubstitutes } from '../lineOrder'

const at = '2026-11-24T14:00:00Z'
const ids = (rows: { id: string }[]) => rows.map((row) => row.id)

describe("an order's rows", () => {
  it('put a substitute right after what it stands for, and other added products last', () => {
    const rows = [{ id: 'milk' }, { id: 'eggs' }, { id: 'soy', added: { at } }, { id: 'oat', added: { at, substitutes: 'milk' } }, { id: 'r1' }]
    expect(ids(withSubstitutes(rows))).toEqual(['milk', 'oat', 'eggs', 'soy', 'r1'])
  })

  it('keep a substitute whose original is gone', () => {
    expect(ids(withSubstitutes([{ id: 'eggs' }, { id: 'oat', added: { at, substitutes: 'milk' } }]))).toEqual(['eggs', 'oat'])
  })
})
