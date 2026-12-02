/**
 * The channels the office offers one person: email, phone alerts, texts, WhatsApp. The person may
 * still silence any of them on their own Notices screen; in-app is everyone's and cannot be. Set
 * from the person's card (the business's own people, or a client's), or by an AI agent ("text
 * Marco his deliveries"). Texts still need the person's own yes before any is sent.
 */

import * as z from 'zod'

import { type PersonChannel, personChannels } from '../core/notifications.ts'
import { parsed } from './chefOrders.ts'

export interface PersonChannelStore {
  /** Keeps the person's channels; the database checks the caller may keep that person (the business's people, or clients). */
  setChannels(membershipId: string, channels: PersonChannel[]): Promise<void>
}

const input = z.object({ id: z.uuid(), channels: z.array(z.enum(personChannels)).max(personChannels.length) })

/** Safe to call again: the same channels give the same answer. */
export async function setPersonChannels(store: PersonChannelStore, raw: unknown): Promise<{ id: string; channels: PersonChannel[] }> {
  const asked = parsed(input, raw)
  const channels = personChannels.filter((channel) => asked.channels.includes(channel))
  await store.setChannels(asked.id, channels)
  return { id: asked.id, channels }
}
