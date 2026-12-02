import { callUseCase } from '@/shared/api/useCase'
import * as z from 'zod'

import type { DeviceAlerts } from '../model'

/**
 * App alerts on this device: whether they can be had here, and turning them on or off. On means
 * the browser's own permission, its subscription with the push service, and the server keeping
 * that subscription for the person. An iPhone or iPad has them only inside the installed app.
 */

const keyAnswer = z.object({ key: z.string().min(1) })

function supported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}
function onApple(): boolean {
  const agent = navigator.userAgent
  return /iPhone|iPad|iPod/.test(agent) || (agent.includes('Macintosh') && navigator.maxTouchPoints > 1)
}
function installed(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** The app's public key, as the push service wants it. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index)
  return bytes
}

async function subscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.ready
  return registration.pushManager.getSubscription()
}

export async function deviceAlerts(): Promise<DeviceAlerts> {
  if (!supported()) return onApple() && !installed() ? 'install_first' : 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission !== 'granted') return 'off'
  return (await subscription()) ? 'on' : 'off'
}

/** Asks the browser, then keeps this device on the server. Safe to call again. */
export async function turnOnAlerts(): Promise<DeviceAlerts> {
  if (!supported()) return deviceAlerts()
  if ((await Notification.requestPermission()) !== 'granted') return deviceAlerts()
  const registration = await navigator.serviceWorker.ready
  const found = await registration.pushManager.getSubscription()
  const made = found ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(keyAnswer.parse(await callUseCase('notifications', 'pushKey', {})).key) }))
  await callUseCase('notifications', 'addPushDevice', made.toJSON())
  return 'on'
}

/** Forgets this device on the server, then with the push service. Safe to call again. */
export async function turnOffAlerts(): Promise<DeviceAlerts> {
  const found = supported() ? await subscription() : null
  if (found) {
    await callUseCase('notifications', 'removePushDevice', { endpoint: found.endpoint })
    await found.unsubscribe()
  }
  return deviceAlerts()
}
