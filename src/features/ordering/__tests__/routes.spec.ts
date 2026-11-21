import { describe, expect, it } from 'vitest'

import { openingView } from '../routes'

describe('where ordering opens', () => {
  it('opens on all products when that is the person’s preference', () => {
    expect(openingView({ openingTheApp: true, startView: 'all' })).toBe('order-catalog')
  })

  it('opens on the usual list by default', () => {
    expect(openingView({ openingTheApp: true, startView: 'usual' })).toBeUndefined()
  })

  it('applies the preference only when the app opens, so the switch can always go back to the usual list', () => {
    expect(openingView({ openingTheApp: false, startView: 'all' })).toBeUndefined()
  })
})
