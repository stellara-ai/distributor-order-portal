/**
 * What the prototype's stand-in sources share: the prototype business's brand,
 * its time zone, a simulated network pause, and the simulated network failure.
 * Local and staging builds only.
 */

import type { IsoDate } from '@core/ordering'

import type { BusinessBrand } from '@/shared/brand'
import { ConnectionError } from '@/shared/connectionError'
import { dayIn } from '@/shared/dates'

/**
 * Hard colors to try every screen under (break-ui for brands): a black, a white, a yellow and a red
 * bar (both bars colored), bars in a blue main color, and a warm cream page with brown bars (the greys
 * lean toward the page), as a business may well choose.
 */
export const testBrands = {
  base: {},
  black: { primary: '#111111', bar: '#000000', barStyle: 'custom', barColor: '#000000', bottomBar: 'same' },
  white: { primary: '#7c3aed', bar: '#ffffff', barStyle: 'custom', barColor: '#ffffff', bottomBar: 'same' },
  yellow: { primary: '#facc15', bar: '#fde047', barStyle: 'custom', barColor: '#fde047', bottomBar: 'same' },
  red: { primary: '#dc2626', bar: '#b91c1c', barStyle: 'custom', barColor: '#b91c1c', bottomBar: 'same' },
  blue: { primary: '#2563eb', bar: '#2563eb', barStyle: 'main', bottomBar: 'same' },
  warm: { primary: '#521f12', bar: '#e8b54a', background: '#f6f1e5', barStyle: 'main', bottomBar: 'same' },
} as const satisfies Record<string, BusinessBrand>
export type TestBrandId = keyof typeof testBrands
export const testBrandIds = Object.keys(testBrands) as TestBrandId[]

let testBrand: TestBrandId = 'base'
/** The colors the prototype's panel chose, from the next time a screen reads the business. */
export function useTestBrand(id: TestBrandId): void {
  testBrand = id
}

/** The prototype business: with no colors it shows the base every business starts from (`src/assets/main.css`). */
export function prototypeBrand(): BusinessBrand {
  return { name: 'Mercado', ...testBrands[testBrand] }
}

/** The invented person at the office. */
export const prototypeOfficePerson = { name: 'Luis Ortega', email: 'luis@mercado.example.com' }

export class PrototypeNetworkError extends ConnectionError {
  constructor() {
    super('The prototype is set to have no connection.')
    this.name = 'PrototypeNetworkError'
  }
}

/** A short pause, so loading states show as they will on a real connection. */
export function pause(ms = 350): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** The calendar day a moment falls on in Miami, the prototype business's time zone. */
export const prototypeTimeZone = 'America/New_York'

export function miamiDay(moment: Date | string): IsoDate {
  return dayIn(moment, prototypeTimeZone)
}

export function todayInMiami(): IsoDate {
  return miamiDay(new Date())
}
