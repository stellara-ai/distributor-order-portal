import { inject, type InjectionKey } from 'vue'

import type { EventChannel, OrderEvent, PersonEvent } from '@core/events'

import type { AppNotification, DeviceAlerts, SmsConsent, SmsConsentChange } from '../model'

export interface MyEvents {
  /** `soon`: the ways the app cannot send this event on yet. */
  events: (PersonEvent & { soon?: EventChannel[] })[]
  sendable: EventChannel[]
  /** "Orders others place", only for a customer with a location that tells whoever ordered. */
  othersOrders?: { on: boolean }
}

/** The person's in-app notifications: from Supabase in the app, invented ones in the demo. */
export interface NotificationsSource {
  /** Part of every query key, so data from two sources never mixes in the cache. */
  readonly key: string
  /** The newest, newest first. */
  list(): Promise<AppNotification[]>
  countUnread(): Promise<number>
  /** Safe to call again: one already read stays as it was. */
  markRead(which: string[] | 'all'): Promise<void>
  /** The events the person may hear of, how each channel stands for them, and the channels the app sends on. */
  myEvents(): Promise<MyEvents>
  /** Turns one channel of one event on or off for them, or back to the business's answer with null; gives back how they all stand. */
  setMyEvent(choice: { event: OrderEvent; channel: EventChannel; on: boolean | null }): Promise<MyEvents>
  /** Turns "Orders others place" on or off for them; gives back how their events stand. */
  setMyOthersOrders(on: boolean): Promise<MyEvents>
  /** How the person's agreement to text messages stands. */
  mySmsConsent(): Promise<SmsConsent>
  /** Agrees or withdraws for one kind of text, for this number; gives how it stands after. */
  setMySmsConsent(change: SmsConsentChange): Promise<SmsConsent>
  /** Whether app alerts can be had on this device, and whether they are on. */
  deviceAlerts(): Promise<DeviceAlerts>
  /** Asks the browser and keeps this device; gives how it stands after. */
  turnOnAlerts(): Promise<DeviceAlerts>
  /** Forgets this device; gives how it stands after. */
  turnOffAlerts(): Promise<DeviceAlerts>
  /** How many of the person's devices have alerts on, this one included. */
  alertDevices(): Promise<number>
  /** Calls `changed` when a new one may have come. Gives the way to stop. */
  listen(changed: () => void): () => void
}

export const notificationsSourceKey: InjectionKey<NotificationsSource> = Symbol('notifications-source')

export function useNotificationsSource(): NotificationsSource {
  const source = inject(notificationsSourceKey)
  if (!source) throw new Error('No notifications source was provided above this screen.')
  return source
}
