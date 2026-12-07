import { describe, expect, it } from 'vitest'

import { appBrand, withAppBrand } from '../appBrand.ts'
import { type SettingKey, settingSpecs } from '../settings.ts'

describe('the app’s own look', () => {
  it('is a brand each setting accepts, and is each setting’s default', () => {
    const parts = Object.entries(appBrand).map(([part, value]) => {
      const spec = settingSpecs[`brand.${part}` as SettingKey] as (typeof settingSpecs)[SettingKey] | undefined
      return { part, accepted: spec?.schema.safeParse(value).success ?? false, isDefault: spec !== undefined && JSON.stringify(spec.default) === JSON.stringify(value) }
    })
    expect(parts.filter((p) => !p.accepted || !p.isDefault)).toEqual([])
  })

  it('holds no images and no name, which are each business’s own', () => {
    expect(Object.keys(appBrand)).not.toEqual(expect.arrayContaining(['logo', 'wordmark', 'icon', 'appName', 'name', 'mark']))
  })

  it('gives way to each part a business set, and fills what it left empty', () => {
    const shown = withAppBrand({ name: 'Mercado', primary: '#0b6e4f', font: undefined, topBarFlatAtRest: false, background: null })
    expect(shown.name).toBe('Mercado')
    expect(shown.primary).toBe('#0b6e4f')
    expect(shown.topBarFlatAtRest).toBe(false)
    expect(shown.font).toBe(appBrand.font)
    expect(shown.background).toBe(appBrand.background)
  })
})
