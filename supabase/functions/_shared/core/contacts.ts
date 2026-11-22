/**
 * How the office reaches the person who sent an order: their own phone and email,
 * or, where they have none, their location's. A value taken from the location says
 * so, so the office knows it is calling the kitchen, not the person.
 * Pure, no I/O; the browser and the use cases share these rules.
 */

export interface ContactDetails {
  /** Stored as an international number, such as +13055550142. */
  phone?: string
  email?: string
}

export interface ReachBy {
  value: string
  /** True when the person has none of their own and this is their location's. */
  fromLocation: boolean
}

export interface Reach {
  phone?: ReachBy
  email?: ReachBy
}

function pick(own: string | undefined, location: string | undefined): ReachBy | undefined {
  if (own?.trim()) return { value: own.trim(), fromLocation: false }
  if (location?.trim()) return { value: location.trim(), fromLocation: true }
  return undefined
}

export function howToReach(person: ContactDetails, location: ContactDetails): Reach {
  const phone = pick(person.phone, location.phone)
  const email = pick(person.email, location.email)
  return { ...(phone ? { phone } : {}), ...(email ? { email } : {}) }
}

/** A US number as it is said, (305) 555-0142; any other number as it was stored. */
export function formatPhone(international: string): string {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(international)
  return us ? `(${us[1]}) ${us[2]}-${us[3]}` : international
}
