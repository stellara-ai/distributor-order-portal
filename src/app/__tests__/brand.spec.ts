import { describe, expect, it } from 'vitest'

import { brandVariables } from '../brand'

describe("a business's brand on screen", () => {
  it('sets every colour the business saved', () => {
    expect(
      brandVariables({ primary: '#527A38', onPrimary: '#FFFFFF', bar: '#F1F0E5', onBar: '#521F12' }),
    ).toEqual({
      '--brand-primary': '#527a38',
      '--brand-accent': '#527a38',
      '--brand-contrast': '#ffffff',
      '--brand-bar': '#f1f0e5',
      '--brand-on-bar': '#521f12',
    })
  })

  it('leaves the bar to follow the primary colour when the business sets no bar colour', () => {
    expect(brandVariables({ primary: '#527a38', onPrimary: '#ffffff' })).toEqual({
      '--brand-primary': '#527a38',
      '--brand-accent': '#527a38',
      '--brand-contrast': '#ffffff',
    })
  })

  it('keeps the Stellara default for any colour that is not a six-digit hex code', () => {
    expect(brandVariables({ primary: 'red', onPrimary: '#fff', bar: 'url(x)', onBar: '#12345g' })).toEqual({})
  })

  it('changes nothing when the business has no brand yet', () => {
    expect(brandVariables(undefined)).toEqual({})
  })
})
