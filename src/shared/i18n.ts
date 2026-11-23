import { createI18n } from 'vue-i18n'

import en from './locales/en.json'
import es from './locales/es.json'

/** English is the master list of keys. A key missing from Spanish fails the type check. */
type MessageSchema = typeof en

export const supportedLocales = ['en', 'es'] as const
export type AppLocale = (typeof supportedLocales)[number]

export function isAppLocale(value: string): value is AppLocale {
  return (supportedLocales as readonly string[]).includes(value)
}

/** The first visit follows the device language; anything else falls back to English. */
export function localeFromDevice(deviceLanguage: string): AppLocale {
  const short = deviceLanguage.toLowerCase().split('-')[0] ?? ''
  return isAppLocale(short) ? short : 'en'
}

export const i18n = createI18n<[MessageSchema], AppLocale, false>({
  legacy: false,
  locale: localeFromDevice(globalThis.navigator?.language ?? 'en'),
  fallbackLocale: 'en',
  messages: { en, es },
})
