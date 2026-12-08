/**
 * A person's own notifications: marking them read, and choosing which events reach them on which
 * channel, and the language they are written in. Called from the list and Preferences, or by an AI
 * agent ("mark them all read", "stop emailing me about new orders", "write to me in Spanish"). Reading the list needs no use case: row-level security shows
 * each person only their own.
 */

import * as z from 'zod'

import { allEvents, type Allowance, type BusinessDefault, type Channel, type ChannelOpen, channels, type ChefPlace, type Choice, choicesFor, offeredChannelsFor, type Preference, type Role } from '../core/notifications.ts'
import { type EventChain, type EventChannel, eventChannels, type EventChoice, orderEvents, type PersonEvent, personEvents, type Side, type TeamGroup } from '../core/events.ts'
import { RefusedError } from '../core/orderInput.ts'
import { parsed } from './chefOrders.ts'

/** What decides a person's choices: who they are, where they order for, and what is set already. */
export interface ChoiceContext {
  membershipId: string
  role: Role
  places: ChefPlace[]
  allowances: Allowance[]
  defaults: BusinessDefault[]
  preferences: Preference[]
  /** The business's channel switches: a channel it has off is not offered. */
  channels: ChannelOpen
  /** The channels the office offers this person; in-app is everyone's. */
  offered: readonly Channel[]
}

/** What decides a person's events (docs/events-plan.md): their side, their team group, the settings of each of their levels, their own choices. */
export interface EventChoiceContext {
  side: Side
  group?: TeamGroup
  /** The business's chain for its team; one chain per location for a customer. */
  chains: EventChain[]
  choices: EventChoice[]
  /** The business's channel switches: a channel it has off is not offered. */
  channels: ChannelOpen
}

export interface NotificationStore {
  /** The caller's own events, in their business; none for someone who is no longer a member. */
  eventContext(): Promise<EventChoiceContext | undefined>
  /** Keeps the caller's own choice; null follows the event again. */
  setEventChoice(choice: { event: EventChoice['event']; channel: EventChannel; value: boolean | null }): Promise<void>
  /** Marks the caller's own unread in-app notifications read: these, or all. Gives how many changed. */
  markRead(which: string[] | 'all'): Promise<number>
  /** The caller's own, in their business; none for someone who is no longer a member. */
  choiceContext(): Promise<ChoiceContext | undefined>
  /** Keeps the caller's own choice. */
  setChoice(choice: { event: Choice['event']; channel: Choice['channel']; enabled: boolean }): Promise<void>
  /** Keeps the caller's language, which their notifications and emails are written in. Gives how many memberships changed. */
  setLanguage(language: 'en' | 'es'): Promise<number>
}

const input = z.union([z.object({ ids: z.array(z.uuid()).min(1).max(200) }), z.object({ all: z.literal(true) })])

/** Safe to call again: one already read stays as it was. */
export async function markRead(store: NotificationStore, raw: unknown): Promise<{ marked: number }> {
  const asked = parsed(input, raw)
  return { marked: await store.markRead('ids' in asked ? asked.ids : 'all') }
}

/** Every switch the caller may see, and how each stands. */
export async function myChoices(store: NotificationStore): Promise<{ choices: Choice[] }> {
  const context = await store.choiceContext()
  if (!context) throw new RefusedError('not_allowed')
  return { choices: choicesFor(context, context.places, context.allowances, context.defaults, context.preferences, offeredChannelsFor(context.channels, context.offered)) }
}

const choiceInput = z.object({ event: z.enum(allEvents), channel: z.enum(channels), enabled: z.boolean() })

/** Turns one event on or off on one channel, for the caller only. Only a switch they are shown, and never a locked one. */
export async function setChoice(store: NotificationStore, raw: unknown): Promise<{ choices: Choice[] }> {
  const asked = parsed(choiceInput, raw)
  const { choices } = await myChoices(store)
  const shown = choices.find((choice) => choice.event === asked.event && choice.channel === asked.channel)
  if (!shown || shown.locked) throw new RefusedError('not_allowed')
  if (shown.on !== asked.enabled) await store.setChoice(asked)
  return myChoices(store)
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

/** The caller's events: each with a channel on for them somewhere, how each channel stands, and the channels the app sends on now. */
export async function myEvents(store: NotificationStore): Promise<{ events: PersonEvent[]; sendable: EventChannel[] }> {
  const context = await store.eventContext()
  if (!context) throw new RefusedError('not_allowed')
  const sendable = offeredChannelsFor(context.channels, eventChannels).filter((channel): channel is EventChannel => (eventChannels as readonly string[]).includes(channel))
  return { events: personEvents(context.side, context.group, context.chains, context.choices), sendable }
}

const eventChoiceInput = z.object({ event: z.enum(orderEvents), channel: z.enum(eventChannels), on: z.boolean().nullable() })

/**
 * Turns one of the caller's events on or off on one channel, for them only; null follows the event
 * again. Only a channel the level has on for them.
 */
export async function setMyEvent(store: NotificationStore, raw: unknown): Promise<{ events: PersonEvent[]; sendable: EventChannel[] }> {
  const asked = parsed(eventChoiceInput, raw)
  const { events } = await myEvents(store)
  const shown = events.find((row) => row.event === asked.event)?.channels.find((channel) => channel.channel === asked.channel)
  if (!shown?.allowed) throw new RefusedError('not_allowed')
  await store.setEventChoice({ event: asked.event, channel: asked.channel, value: asked.on })
  return myEvents(store)
}
