/**
 * A client's own settings and its locations', where they differ from the business's (decided
 * 2026-11-30): whether its people sign on their own device; per location, whether its people see
 * the office's changes, and which of the customer notifications they may get. Each is the
 * business's until changed, and can go back to it. Per location too: whether everyone who may
 * open it is told of its orders, or only the person who placed each (decided 2026-12-01). Whoever keeps clients changes them; the
 * database checks again. An AI agent asks the same way ("let Hialeah's people stop getting
 * delivery notices", "does this client sign on its phones").
 */
import * as z from 'zod'

import type { ClientPayments, ClientSettings, LocationAnswers } from '../core/clientSettings.ts'
import { clientPaymentsInput } from '../core/payments.ts'
import { type ChefEvent, chefEvents } from '../core/notifications.ts'
import { RefusedError } from '../core/orderInput.ts'
import { arrivals, reasonList, type SigningChoices } from '../core/signing.ts'
import { parsed } from './chefOrders.ts'


export interface ClientSettingsStore {
  /** None when the client is not the business's. */
  settings(clientId: string): Promise<ClientSettings | undefined>
  saveClient(clientId: string, clientSigns: boolean | null): Promise<void>
  /** A location's own answers; null puts the business's back. */
  saveLocation(locationId: string, own: LocationAnswers): Promise<void>
  /** A client's own answers on signing, or one of its locations'; all left out puts the level above's back. */
  saveSigning(clientId: string, locationId: string | null, own: SigningChoices): Promise<void>
  /** The client's own payment settings named; null puts the business's back. */
  savePayments(clientId: string, own: { [K in keyof ClientPayments]?: ClientPayments[K] | null }): Promise<void>
}

const id = z.uuid()
const choice = z.boolean().nullable()
const clientInput = z.object({ clientId: id, clientSigns: choice })
const locationInput = z.object({
  locationId: id,
  seesChanges: choice,
  everyone: choice.default(null),
  tellSigner: choice.default(null),
  allowances: z.strictObject(Object.fromEntries(chefEvents.map((event) => [event, choice])) as Record<ChefEvent, typeof choice>),
})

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

/** Whether a location's people see the office's changes, whether all of them are told of its orders, whether the person signed for is told, and which customer notifications they may get; null: as the business says. */
export async function saveLocationSettings(store: ClientSettingsStore, raw: unknown): Promise<{ locationId: string }> {
  const input = parsed(locationInput, raw)
  await store.saveLocation(input.locationId, { seesChanges: input.seesChanges, everyone: input.everyone, tellSigner: input.tellSigner, allowances: input.allowances })
  return { locationId: input.locationId }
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

export type { ClientPayments, ClientSettings, LocationAnswers }
