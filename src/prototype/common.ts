/**
 * What the prototype's stand-in sources share: the prototype business's brand,
 * its time zone, a simulated network pause, and the simulated network failure.
 * Local and staging builds only.
 */

import type { IsoDate } from '@core/ordering'

import type { BusinessBrand } from '@/shared/brand'
import { ConnectionError } from '@/shared/connectionError'
import { dayIn } from '@/shared/dates'

/** The prototype business: it sets no colours, so it shows the base every business starts from (`src/assets/main.css`). */
export const prototypeBrand: BusinessBrand = {
  name: 'Mercado',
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
