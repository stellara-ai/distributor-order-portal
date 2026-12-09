/**
 * A client's own settings and its locations', where they differ from the business's (decided
 * 2026-11-30): whether its people sign on their own device, how invoices are signed, and its payment
 * settings. Each is the business's until changed, and can go back to it. What its customers see and
 * hear of their orders is in Notifications and events (eventSettings.ts). Whoever keeps clients
 * changes them; the database checks again. An AI agent asks the same way ("does this client sign on
 * its phones").
 */
import * as z from 'zod'

import type { ClientPayments, ClientSettings } from '../core/clientSettings.ts'
import { clientFeaturesInput, type CustomerFeature } from '../core/customerFeatures.ts'
import { clientPaymentsInput } from '../core/payments.ts'
import { RefusedError } from '../core/orderInput.ts'
import { arrivals, reasonList, type SigningChoices } from '../core/signing.ts'
import { parsed } from './chefOrders.ts'


export interface ClientSettingsStore {
  /** None when the client is not the business's. */
  settings(clientId: string): Promise<ClientSettings | undefined>
  saveClient(clientId: string, clientSigns: boolean | null): Promise<void>
  /** A client's own answers on signing, or one of its locations'; all left out puts the level above's back. */
  saveSigning(clientId: string, locationId: string | null, own: SigningChoices): Promise<void>
  /** The client's own payment settings named; null puts the business's back. */
  savePayments(clientId: string, own: { [K in keyof ClientPayments]?: ClientPayments[K] | null }): Promise<void>
  /** What the client's people may use, where it differs from the business; null puts the business's back. */
  saveFeatures(clientId: string, own: { [K in CustomerFeature]?: boolean | null }): Promise<void>
}

const id = z.uuid()
const choice = z.boolean().nullable()
const clientInput = z.object({ clientId: id, clientSigns: choice })

const signingInput = z.object({
  clientId: id,
  locationId: id.nullable().default(null),
  signing: z.strictObject({ arrival: z.enum(arrivals).optional(), reasons: reasonList.optional(), checkItems: z.boolean().optional() }),
})

export async function clientSettings(store: ClientSettingsStore, raw: unknown): Promise<ClientSettings> {
  const { clientId } = parsed(z.object({ clientId: id }), raw)
  const found = await store.settings(clientId)
  if (!found) throw new RefusedError('not_allowed')
  return found
}

/** Whether the client's people sign on their own device; null: as the business says. */
export async function saveClientSettings(store: ClientSettingsStore, raw: unknown): Promise<{ clientId: string }> {
  const input = parsed(clientInput, raw)
  await store.saveClient(input.clientId, input.clientSigns)
  return { clientId: input.clientId }
}

/**
 * How a client's invoices are signed, or one location's, where it differs: the question before the
 * signature, its own reasons, and whether items are checked. What is left out is the level above's.
 */
export async function saveSigningChoices(store: ClientSettingsStore, raw: unknown): Promise<{ clientId: string; locationId: string | null }> {
  const input = parsed(signingInput, raw)
  await store.saveSigning(input.clientId, input.locationId, input.signing)
  return { clientId: input.clientId, locationId: input.locationId }
}

/**
 * A client's own payment settings where they differ from the business's: its terms (which move the
 * due dates of its invoices still owed), how its statements are grouped, whether its billing contacts
 * get receipts, and whether its people see what is paid. Null puts the business's back. Someone who
 * keeps clients or payments may; the database checks again.
 */
export async function saveClientPayments(store: ClientSettingsStore, raw: unknown): Promise<{ clientId: string }> {
  const { clientId, ...own } = parsed(clientPaymentsInput, raw)
  await store.savePayments(clientId, own as { [K in keyof ClientPayments]?: ClientPayments[K] | null })
  return { clientId }
}

/**
 * What a client's people may use beyond placing an order, where it differs from the business's:
 * favorites, reminders, a favorite's days, an order that sends on its own, the pictures view, the
 * suggestion to keep an order as a favorite. Null puts the business's back. Whoever keeps clients may.
 */
export async function saveClientFeatures(store: ClientSettingsStore, raw: unknown): Promise<{ clientId: string }> {
  const { clientId, ...own } = parsed(clientFeaturesInput, raw)
  await store.saveFeatures(clientId, own)
  return { clientId }
}

export type { ClientPayments, ClientSettings }
