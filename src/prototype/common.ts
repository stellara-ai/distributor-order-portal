/**
 * What the prototype's stand-in sources share: the prototype business's brand,
 * its time zone, a simulated network pause, and the simulated network failure.
 * Local and staging builds only.
 */

import type { IsoDate } from '@core/ordering'

import type { BusinessBrand } from '@/shared/brand'
import { dayIn } from '@/shared/dates'

/**
 * The prototype business's brand, from its brand board: Ivory top bar with the
 * light logo and Warm Brown text (Warm Brown bar with the dark logo in dark
 * appearance), Leaf Green for actions and entered quantities.
 * The logo files are kept on this computer only (git ignores the folder).
 */
export const prototypeBrand: BusinessBrand = {
  name: 'Mercado',
  primary: '#527A38',
  onPrimary: '#FFFFFF',
  bar: '#F1F0E5',
  onBar: '#521F12',
  barDark: '#521F12',
  onBarDark: '#F1F0E5',
  logo: {
    symbol: '/prototype-brand/logo-symbol.png',
    wordmark: '/prototype-brand/logo-wordmark.png',
    symbolDark: '/prototype-brand/logo-symbol-dark.png',
    wordmarkDark: '/prototype-brand/logo-wordmark-dark.png',
  },
}

export class PrototypeNetworkError extends Error {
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
