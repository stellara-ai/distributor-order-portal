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

/** This device's subscription, if it has one. Never waits for a service worker that is not there (the dev server has none). */
async function subscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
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

/**
 * On signing out: this device stops getting the person's alerts, as production apps do, so a
 * shared phone never shows the last person's. The server forgets it (given a moment, never holding
 * up the sign-out); the subscription is cancelled either way, so its push service refuses any
 * alert still sent to it and the worker forgets it then. Never fails.
 */
export async function forgetThisDevice(): Promise<void> {
  try {
    const found = supported() ? await subscription() : null
    if (!found) return
    const told = callUseCase('notifications', 'removePushDevice', { endpoint: found.endpoint })
    await Promise.race([told, new Promise((settle) => setTimeout(settle, 3000))]).catch((error: unknown) => console.warn('Forgetting this device for alerts failed', error))
    await found.unsubscribe()
  } catch (error) {
    console.warn('Turning alerts off on signing out failed', error)
  }
}
