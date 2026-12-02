/**
 * App alerts on a person's devices: turning them on for this device (the browser's subscription,
 * kept for the caller's own membership), off again, and sending one alert to every device a person
 * has. Called by the person's Notices screen and by the notification worker. The browser asks for
 * the app's public key first; the private one never leaves the server.
 */

import * as z from 'zod'

import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'
import { UndeliverableError } from './notifyWorker.ts'

export interface PushDevice {
  endpoint: string
  p256dh: string
  auth: string
}

export interface PushDeviceStore {
  /** Keeps the device for the caller's own membership; the same device again changes nothing. */
  add(device: PushDevice): Promise<void>
  /** Forgets the caller's own device. */
  remove(endpoint: string): Promise<void>
  /** How many devices the caller has alerts on, this one included. */
  count(): Promise<number>
}

const device = z.object({
  endpoint: z.url().max(1000).refine((url) => url.startsWith('https://')),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})

/** The app's public key for alerts, which the browser needs to turn them on. */
export function pushKey(publicKey: string | undefined): { key: string } {
  if (!publicKey) throw new RefusedError('not_allowed', 'alerts_off')
  return { key: publicKey }
}

/** Turns alerts on for this device. Safe to call again. */
export async function addPushDevice(store: PushDeviceStore, raw: unknown): Promise<{ on: true }> {
  const { endpoint, keys } = parsed(device, raw)
  await store.add({ endpoint, p256dh: keys.p256dh, auth: keys.auth })
  return { on: true }
}

/** Turns alerts off for this device. Safe to call again. */
export async function removePushDevice(store: PushDeviceStore, raw: unknown): Promise<{ on: false }> {
  const { endpoint } = parsed(z.object({ endpoint: z.string().min(1).max(1000) }), raw)
  await store.remove(endpoint)
  return { on: false }
}

/** How many of the caller's devices have alerts on: none means no alert reaches them anywhere. */
export async function myAlertDevices(store: PushDeviceStore): Promise<{ devices: number }> {
  return { devices: await store.count() }
}

/** What a push service said: delivered, or the device is gone (uninstalled, reset, alerts turned off). */
export type PushOutcome = 'sent' | 'gone'

export interface PushTools {
  devicesOf(membershipId: string): Promise<PushDevice[]>
  forget(endpoint: string): Promise<void>
  /** The person's unread in-app notifications, for the count on the app's icon. */
  unreadOf(membershipId: string): Promise<number>
  send(device: PushDevice, message: string): Promise<PushOutcome>
}

/** The alert as the device's service worker reads it. */
export interface PushMessage {
  title: string
  body: string
  link?: string
  /** The count shown on the app's icon. */
  badge: number
}

/**
 * Sends one alert to every device the person has turned alerts on, and forgets each device its push
 * service says is gone. Undeliverable when the person has no device left: nothing to try again.
 */
export async function pushToPerson(tools: PushTools, membershipId: string | null, payload: { title: string; body: string; link?: string }): Promise<void> {
  if (!membershipId) throw new UndeliverableError('No person for an alert')
  const devices = await tools.devicesOf(membershipId)
  if (devices.length === 0) throw new UndeliverableError('No device with alerts on')
  const message: PushMessage = { title: payload.title, body: payload.body, ...(payload.link ? { link: payload.link } : {}), badge: await tools.unreadOf(membershipId) }
  let sent = 0
  for (const one of devices) {
    if ((await tools.send(one, JSON.stringify(message))) === 'sent') sent += 1
    else await tools.forget(one.endpoint)
  }
  if (sent === 0) throw new UndeliverableError('Every device with alerts on is gone')
}
