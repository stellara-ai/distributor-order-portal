import { describe, expect, it } from 'vitest'

import { resolveTheme } from '../appearance'

describe('the appearance a person chose', () => {
  it('follows the phone when set to automatic', () => {
    expect(resolveTheme('auto', true)).toBe('dark')
    expect(resolveTheme('auto', false)).toBe('light')
  })

  it('keeps a pinned choice whatever the phone is set to', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('contrast', true)).toBe('contrast')
  })
})
