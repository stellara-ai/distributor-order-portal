import { describe, expect, it } from 'vitest'

import { isAppLocale, localeFromDevice } from '../i18n'
import en from '../locales/en.json'
import es from '../locales/es.json'

function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    keysOf(child, prefix ? `${prefix}.${key}` : key),
  )
}

describe('translation files', () => {
  it('have the same keys in English and Spanish', () => {
    expect(keysOf(es).sort()).toEqual(keysOf(en).sort())
  })

  it('have no empty text', () => {
    for (const messages of [en, es]) {
      const empty = keysOf(messages).filter((key) => {
        const text = key.split('.').reduce<unknown>(
          (node, part) => (node as Record<string, unknown>)[part],
          messages,
        )
        return typeof text !== 'string' || text.trim() === ''
      })
      expect(empty).toEqual([])
    }
  })
})

describe('language from the device', () => {
  it('uses Spanish for any Spanish region', () => {
    expect(localeFromDevice('es-US')).toBe('es')
    expect(localeFromDevice('ES')).toBe('es')
  })

  it('falls back to English for anything else', () => {
    expect(localeFromDevice('fr-FR')).toBe('en')
    expect(localeFromDevice('')).toBe('en')
  })

  it('recognises only supported languages', () => {
    expect(isAppLocale('es')).toBe(true)
    expect(isAppLocale('fr')).toBe(false)
  })
})
