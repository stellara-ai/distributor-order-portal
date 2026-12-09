/**
 * A person's own notifications: marking them read, and choosing which events reach them on which
 * channel, and the language they are written in. Called from the list and Preferences, or by an AI
 * agent ("mark them all read", "stop emailing me about new orders", "write to me in Spanish"). Reading the list needs no use case: row-level security shows
 * each person only their own.
 */

import * as z from 'zod'

import { type ChannelOpen, customerEvents, driverEvents, type NotificationEvent, offeredChannelsFor, officeEvents } from '../core/notifications.ts'
import { whatsappReadyFor } from '../core/whatsapp.ts'
import { type EventChain, type EventChannel, eventChannels, type EventChoice, orderEvents, type PersonEvent, personEvents, type Side, type TeamGroup } from '../core/events.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

/** What decides a person's events (docs/events-plan.md): their side, their team group, the settings of each of their levels, their own choices. */
export interface EventChoiceContext {
  side: Side
  group?: TeamGroup
  /** The business's chain for its team; one chain per location for a customer. */
  chains: EventChain[]
  choices: EventChoice[]
  /** A team person's permissions: the team's and the account's events are for whoever manages them. */
  held?: string[]
  /** The business's channel switches: a channel it has off is not offered. */
  channels: ChannelOpen
  /**
   * "Orders others place": only for a customer with a location that tells whoever ordered, not
   * everyone there. On, they hear of their colleagues' orders there too, on the same channels.
   */
  othersOrders?: { on: boolean }
}

export interface NotificationStore {
  /** The caller's own events, in their business; none for someone who is no longer a member. */
  eventContext(): Promise<EventChoiceContext | undefined>
  /** Keeps the caller's own choice; null follows the event again. */
  setEventChoice(choice: { event: EventChoice['event']; channel: EventChannel; value: boolean | null }): Promise<void>
  /** Keeps whether the caller, one of a client's people, hears of orders others place. */
  setOthersOrders(on: boolean): Promise<void>
  /** Marks the caller's own unread in-app notifications read: these, or all. Gives how many changed. */
  markRead(which: string[] | 'all'): Promise<number>
  /** Keeps the caller's language, which their notifications and emails are written in. Gives how many memberships changed. */
  setLanguage(language: 'en' | 'es'): Promise<number>
}

const input = z.union([z.object({ ids: z.array(z.uuid()).min(1).max(200) }), z.object({ all: z.literal(true) })])

/** Safe to call again: one already read stays as it was. */
export async function markRead(store: NotificationStore, raw: unknown): Promise<{ marked: number }> {
  const asked = parsed(input, raw)
  return { marked: await store.markRead('ids' in asked ? asked.ids : 'all') }
}

const languageInput = z.object({ language: z.enum(['en', 'es']) })

/**
 * The language the caller's notifications and emails are written in, from now on: the one they
 * chose for their screen. Those already written stay as they are. Safe to call again.
 */
export async function setMyLanguage(store: NotificationStore, raw: unknown): Promise<{ language: 'en' | 'es' }> {
  const { language } = parsed(languageInput, raw)
  if ((await store.setLanguage(language)) === 0) throw new RefusedError('not_allowed')
  return { language }
}

/** What a person's Preferences show of their events. `othersOrders` only where it is offered. */
export interface MyEvents {
  /** `soon`: the ways the app cannot send this event on yet (WhatsApp, until Meta approves its template). */
  events: (PersonEvent & { soon?: EventChannel[] })[]
  sendable: EventChannel[]
  othersOrders?: { on: boolean }
}

/**
 * The caller's events: each with a channel on for them somewhere, how each channel stands, and the
 * channels the app sends on now. A customer's channels cover the orders they are told of: every
 * order at a location that tells everyone there, their own at one that tells whoever ordered,
 * unless they turned on "Orders others place".
 */
export async function myEvents(store: NotificationStore): Promise<MyEvents> {
  const context = await store.eventContext()
  if (!context) throw new RefusedError('not_allowed')
  const sendable = offeredChannelsFor(context.channels, eventChannels).filter((channel): channel is EventChannel => (eventChannels as readonly string[]).includes(channel))
  const heard: readonly NotificationEvent[] = context.side === 'customers' ? customerEvents : context.group === 'drivers' ? driverEvents : officeEvents
  const events = personEvents(context.side, context.group, context.chains, context.choices, context.held).map((row) => (whatsappReadyFor(row.event, heard) ? row : { ...row, soon: ['whatsapp' as const] }))
  return { events, sendable, ...(context.othersOrders ? { othersOrders: context.othersOrders } : {}) }
}

const eventChoiceInput = z.object({ event: z.enum(orderEvents), channel: z.enum(eventChannels), on: z.boolean().nullable() })

/**
 * Turns one of the caller's events on or off on one channel, for them only; null follows the event
 * again. Only a channel the level has on for them; a choice may always be cleared, even on a
 * channel the business has since turned off.
 */
export async function setMyEvent(store: NotificationStore, raw: unknown): Promise<MyEvents> {
  const asked = parsed(eventChoiceInput, raw)
  const { events } = await myEvents(store)
  const shown = events.find((row) => row.event === asked.event)?.channels.find((channel) => channel.channel === asked.channel)
  if (asked.on !== null && !shown?.allowed) throw new RefusedError('not_allowed')
  await store.setEventChoice({ event: asked.event, channel: asked.channel, value: asked.on })
  return myEvents(store)
}

const othersOrdersInput = z.object({ on: z.boolean() })

/**
 * "Orders others place": whether the caller hears of the orders their colleagues place at their
 * locations that tell only whoever ordered, on the same channels as their own. Only a customer with
 * such a location. Safe to call again.
 */
export async function setMyOthersOrders(store: NotificationStore, raw: unknown): Promise<MyEvents> {
  const { on } = parsed(othersOrdersInput, raw)
  const context = await store.eventContext()
  if (!context?.othersOrders) throw new RefusedError('not_allowed')
  await store.setOthersOrders(on)
  return myEvents(store)
}
