/** One in-app notification, as its reader sees it: the words were written for them, in their language. */
export interface AppNotification {
  id: string
  title: string
  body: string
  /** The order's location, for a customer with more than one. */
  place?: string
  /** Where in the app it leads: a path, such as /office/orders/1035. */
  to?: string
  createdAt: string
  read: boolean
}

/** How many of the newest the list shows. */
export const LIST_SIZE = 50

/**
 * The path a notification's link leads to in this app. Links are written whole for email, with
 * the business's own address; inside the app only the path and query count, so it opens here.
 */
export function pathOf(link: string | undefined): string | undefined {
  if (!link) return undefined
  try {
    const { pathname, search } = new URL(link)
    return pathname.startsWith('/') ? `${pathname}${search}` : undefined
  } catch {
    return undefined
  }
}

/** One switch in Preferences: an event on a channel, on or off for this person, and whether it is theirs to change. */
export interface NotificationChoice {
  event: string
  channel: string
  on: boolean
  locked: boolean
}

/** How a person's agreement to text messages stands, for the number it is for. */
export interface SmsConsent {
  /** The number the answers are for, as texts are sent (+1 and ten digits); none yet. */
  phone: string | undefined
  orders: boolean
  marketing: boolean
  /** The business's name, as it appears in the words beside each switch. */
  business: string
  /** Whether they have ever answered: until then, the customer's first screen asks once. */
  answered: boolean
}

export type SmsConsentChange = { phone: string; kind: 'orders' | 'marketing'; granted: boolean; language: 'en' | 'es' }

/** App alerts on this device: not available here, only from the installed app (iPhone), blocked in the browser, off, or on. */
export type DeviceAlerts = 'unsupported' | 'install_first' | 'blocked' | 'off' | 'on'
